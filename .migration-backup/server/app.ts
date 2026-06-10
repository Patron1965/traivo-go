import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import http from 'http';
import QRCode from 'qrcode';
import { Server as SocketIOServer } from 'socket.io';
import { mobileRoutes } from './routes/mobile';
import { teamsAliasRouter } from './routes/mobile/teams';
import { aiRoutes } from './routes/ai';
import { plannerRoutes } from './routes/planner';
import { startWebSocketBridge, stopWebSocketBridge, getBridgeStatus } from './websocketBridge';
import { wsTokens } from './routes/mobile/notifications';
import { requireAuth } from './middleware/requireAuth';
import { aiRateLimit } from './middleware/aiRateLimit';
import { TRAIVO_API_URL, IS_MOCK_MODE, plannixFetch, getAuthHeader } from './routes/mobile/proxyHelper';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  path: '/ws',
});

(global as any).__socketIO = io;

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (token) {
    const entry = wsTokens.get(token as string);
    if (entry) {
      (socket as any).authenticatedResourceId = entry.resourceId;
      (socket as any).authenticatedTenantId = entry.tenantId;
      (socket as any).allowedTeamIds = entry.allowedTeamIds;
      wsTokens.delete(token as string);
      return next();
    }
  }
  return next(new Error('Authentication required'));
});

io.on('connection', (socket) => {
  const authenticatedResourceId = (socket as any).authenticatedResourceId as string;
  const authenticatedTenantId = (socket as any).authenticatedTenantId as string;
  const allowedTeamIds = (socket as any).allowedTeamIds as string[];
  console.log(`WebSocket client connected: ${socket.id} (resource: ${authenticatedResourceId}, tenant: ${authenticatedTenantId})`);

  socket.on('join', (data: { resourceId?: string; tenantId?: string; teamId?: string }) => {
    if (!authenticatedResourceId) {
      console.warn(`[WS] Blocked room join: socket ${socket.id} is not authenticated`);
      return;
    }
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked room join: socket ${socket.id} tried resource:${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    socket.join(`resource:${authenticatedResourceId}`);
    if (data.teamId) {
      const requestedTeamId = String(data.teamId);
      if (!Array.isArray(allowedTeamIds) || !allowedTeamIds.includes(requestedTeamId)) {
        console.warn(`[WS] Blocked team room join: socket ${socket.id} tried team:${requestedTeamId} but is not authorized`);
      } else {
        socket.join(`team:${requestedTeamId}`);
      }
    }
  });

  socket.emit('connected', {
    type: 'connected',
    message: 'Anslutning etablerad',
    timestamp: new Date().toISOString(),
    v: 1,
  });

  socket.on('ping', () => {
    socket.emit('pong', { type: 'pong', timestamp: new Date().toISOString(), v: 1 });
  });

  socket.on('position_update', (data: any) => {
    if (!authenticatedResourceId) return;
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked position_update: socket ${socket.id} claimed resource ${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    const safeData = { ...data, resourceId: authenticatedResourceId, tenantId: authenticatedTenantId };
    socket.to(`resource:${authenticatedResourceId}`).emit('position_update', safeData);
  });

  socket.on('route:optimized', (data: any) => {
    if (!authenticatedResourceId) return;
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked route:optimized: socket ${socket.id} claimed resource ${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    socket.to(`resource:${authenticatedResourceId}`).emit('route:optimized', { ...data, resourceId: authenticatedResourceId });
  });

  socket.on('route_optimized', (data: any) => {
    if (!authenticatedResourceId) return;
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked route_optimized: socket ${socket.id} claimed resource ${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    const safeData = { ...data, resourceId: authenticatedResourceId };
    socket.to(`resource:${authenticatedResourceId}`).emit('route_optimized', safeData);
    socket.to(`resource:${authenticatedResourceId}`).emit('route:optimized', safeData);
  });

  socket.on('route:reoptimizing', (data: any) => {
    if (!authenticatedResourceId) return;
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked route:reoptimizing: socket ${socket.id} claimed resource ${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    socket.to(`resource:${authenticatedResourceId}`).emit('route:reoptimizing', { ...data, resourceId: authenticatedResourceId });
  });

  socket.on('route_reoptimizing', (data: any) => {
    if (!authenticatedResourceId) return;
    if (data.resourceId && String(data.resourceId) !== String(authenticatedResourceId)) {
      console.warn(`[WS] Blocked route_reoptimizing: socket ${socket.id} claimed resource ${data.resourceId} but authenticated as ${authenticatedResourceId}`);
      return;
    }
    const safeData = { ...data, resourceId: authenticatedResourceId };
    socket.to(`resource:${authenticatedResourceId}`).emit('route_reoptimizing', safeData);
    socket.to(`resource:${authenticatedResourceId}`).emit('route:reoptimizing', safeData);
  });

  socket.on('disconnect', () => {
    console.log(`WebSocket client disconnected: ${socket.id}`);
  });
});

(app as any).io = io;

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '10mb' }));

function deprecationHeaders(_req: express.Request, res: express.Response, next: express.NextFunction) {
  res.set('Deprecation', 'true');
  res.set('Sunset', '2027-06-01');
  const v1Path = _req.originalUrl.replace('/api/', '/api/v1/');
  res.set('Link', `<${v1Path}>; rel="successor-version"`);
  next();
}

function derivePlannerSessionToken(plannerKey: string): string {
  return crypto.createHmac('sha256', plannerKey).update('planner-session-v1').digest('hex');
}

function plannerAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const plannerKey = process.env.PLANNER_API_KEY;
  if (!plannerKey) {
    return res.status(503).json({ error: 'Planner-åtkomst är inte konfigurerad' });
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    let bearerValid = false;
    try {
      bearerValid = token.length === plannerKey.length &&
        crypto.timingSafeEqual(Buffer.from(token), Buffer.from(plannerKey));
    } catch {
      bearerValid = false;
    }
    if (bearerValid) return next();
    return res.status(403).json({ error: 'Ogiltiga uppgifter' });
  }
  const cookieHeader = req.headers.cookie || '';
  const tokenCookie = cookieHeader.split(';').map(c => c.trim()).find(c => c.startsWith('planner_token='));
  const cookieToken = tokenCookie ? tokenCookie.slice('planner_token='.length) : '';
  const expectedSessionToken = derivePlannerSessionToken(plannerKey);
  if (cookieToken.length === expectedSessionToken.length &&
      crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(expectedSessionToken))) return next();
  res.set('WWW-Authenticate', 'Bearer realm="Planner API"');
  return res.status(401).json({ error: 'Autentisering krävs' });
}

app.use('/api/v1/mobile/ai', requireAuth, aiRateLimit, aiRoutes);
app.use('/api/v1/mobile', mobileRoutes);
app.use('/api/v1/planner', plannerAuthMiddleware, plannerRoutes);
app.use('/api/v1/teams', teamsAliasRouter);

app.use('/api/mobile/ai', deprecationHeaders, requireAuth, aiRateLimit, aiRoutes);
app.use('/api/mobile', deprecationHeaders, mobileRoutes);
app.use('/api/planner', deprecationHeaders, plannerAuthMiddleware, plannerRoutes);
app.use('/api/teams', teamsAliasRouter);

app.get('/api/version', (_req, res) => {
  res.json({ current: 'v1', supported: ['v1'], deprecatedUnversioned: true, sunset: '2027-06-01' });
});

app.get('/api/v1/mobile/app-config', (_req, res) => {
  res.json({
    maintenance: { enabled: false, message: null },
    versions: { minimum: '1.0.0', recommended: '1.2.0' },
    features: {
      offlineMode: true,
      aiAssistant: true,
      gpsTracking: true,
      pushNotifications: true,
      etaNotifications: true,
      checklists: true,
      photoUpload: true,
      signatures: true,
      breakReminders: true,
      customerChangeRequests: true,
      teamView: true,
      statistics: true,
      darkMode: false,
    },
    navigation: {
      tabs: ['home', 'orders', 'todo', 'map', 'report'],
      hamburgerMenu: ['settings', 'team', 'statistics', 'notifications', 'deviations'],
    },
    tenant: { name: 'Traivo Demo', industry: 'waste_management' },
  });
});

app.get(['/api/v1/mobile/version-check', '/api/mobile/version-check'], (req, res) => {
  const version = (req.query.version as string) || '1.0.0';
  const [major] = version.split('.').map(Number);
  res.json({
    currentVersion: version,
    minimumVersion: '1.0.0',
    recommendedVersion: '1.2.0',
    forceUpdate: major < 1,
    recommendUpdate: version < '1.2.0',
  });
});

app.get(['/api/v1/health', '/api/health', '/healthz'], (_req, res) => {
  const bridge = getBridgeStatus();
  res.json({ status: 'ok', service: 'traivo-go-api', wsBridge: bridge, apiVersion: 'v1' });
});

app.get(['/api/v1/system/integrations/health', '/api/system/integrations/health'], async (req, res) => {
  if (IS_MOCK_MODE) {
    return res.json({ status: 'ok', integrations: [], timestamp: new Date().toISOString() });
  }
  try {
    const { status, data } = await plannixFetch('/api/v1/system/integrations/health', {
      headers: getAuthHeader(req as any),
    });
    res.status(status).json(data);
  } catch {
    res.json({
      status: 'degraded',
      integrations: [{ name: 'traivo-one', status: 'unreachable', critical: true }],
      timestamp: new Date().toISOString(),
    });
  }
});

const projectRoot = process.cwd();
const metroDir = path.join(projectRoot, 'dist-metro');
const templatesDir = path.join(projectRoot, 'server', 'templates');
console.log(`[init] projectRoot=${projectRoot}, templatesDir=${templatesDir}, exists=${fs.existsSync(templatesDir)}`);

let cachedAppJson: any = null;
let cachedSdkVersion: string = '54.0.0';

function loadAppJson() {
  try {
    cachedAppJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'app.json'), 'utf-8'));
  } catch (e) {
    console.error('Failed to load app.json:', e);
    cachedAppJson = { expo: { name: 'Traivo Go', slug: 'fltapp', splash: {} } };
  }
}

function loadSdkVersion() {
  try {
    cachedSdkVersion = JSON.parse(fs.readFileSync(path.join(projectRoot, 'node_modules', 'expo', 'package.json'), 'utf-8')).version;
  } catch {
    cachedSdkVersion = '54.0.0';
  }
}

loadAppJson();
loadSdkVersion();

function getAppJson() {
  return cachedAppJson;
}

function getExpoSdkVersion(): string {
  return cachedSdkVersion;
}

function getHostUrl(req: express.Request): string {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5000';
  return `${proto}://${host}`;
}

function getHostUri(req: express.Request): string {
  return (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5000') as string;
}

function buildManifest(platform: 'ios' | 'android', req: express.Request) {
  const appJson = getAppJson();
  const expo = appJson.expo;
  const hostUrl = getHostUrl(req);
  const hostUri = getHostUri(req);
  const sdkVersion = getExpoSdkVersion();
  const sdkMajor = sdkVersion.split('.')[0] + '.0.0';

  const bundlePath = path.join(metroDir, platform, 'index.bundle');
  let bundleHash = '';
  try {
    const stat = fs.statSync(bundlePath);
    bundleHash = `?v=${stat.mtimeMs.toString(36)}`;
  } catch {}
  const bundleUrl = `${hostUrl}/bundles/${platform}/index.bundle${bundleHash}`;

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    runtimeVersion: `exposdk:${sdkMajor}`,
    launchAsset: {
      key: 'bundle',
      contentType: 'application/javascript',
      url: bundleUrl,
    },
    assets: [],
    metadata: {},
    extra: {
      eas: {},
      expoClient: {
        ...expo,
        sdkVersion: sdkMajor,
        platforms: ['ios', 'android', 'web'],
        iconUrl: `${hostUrl}/assets/icon.png`,
        hostUri,
        splash: {
          ...expo.splash,
          imageUrl: `${hostUrl}/assets/${expo.splash?.image?.replace('./', '') || 'splash-icon.png'}`,
        },
      },
      expoGo: {
        debuggerHost: hostUri,
        developer: {
          tool: 'expo-cli',
        },
        packagerOpts: {
          dev: false,
        },
        mainModuleName: 'index',
      },
      scopeKey: `@anonymous/${expo.slug}`,
    },
  };
}

function serveManifest(platform: 'ios' | 'android', req: express.Request, res: express.Response) {
  try {
    const manifest = buildManifest(platform, req);
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('expo-protocol-version', '0');
    res.setHeader('expo-sfv-version', '0');
    res.setHeader('cache-control', 'private, max-age=0');
    res.send(JSON.stringify(manifest));
  } catch (e) {
    console.error('Failed to serve manifest:', e);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to generate manifest' });
    }
  }
}

app.get('/manifest/:platform', (req, res) => {
  const platform = req.params.platform as string;
  if (platform !== 'ios' && platform !== 'android') {
    return res.status(404).json({ error: 'Invalid platform' });
  }
  serveManifest(platform, req, res);
});

const bundleCache: Record<string, { content: string; mtime: number }> = {};
const DEV_DOMAIN = '143744bc-0950-40ae-a71f-7334bd02d088-00-2jqn3h1bml74q.kirk.replit.dev';

app.get('/bundles/:platform/index.bundle', (req, res) => {
  const platform = req.params.platform;
  if (platform !== 'ios' && platform !== 'android') {
    return res.status(404).send('Invalid platform');
  }
  const bundlePath = path.join(metroDir, platform, 'index.bundle');
  if (!fs.existsSync(bundlePath)) {
    return res.status(404).send('Bundle not found. Run: bash scripts/build.sh');
  }
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  const cacheKey = `${platform}:${host}`;

  try {
    const stat = fs.statSync(bundlePath);
    const mtime = stat.mtimeMs;
    const cached = bundleCache[cacheKey];

    if (!cached || cached.mtime !== mtime) {
      let bundle = fs.readFileSync(bundlePath, 'utf-8');
      if (host && host !== 'localhost:5000' && host !== 'localhost') {
        bundle = bundle.replaceAll(DEV_DOMAIN, host);
      }
      bundleCache[cacheKey] = { content: bundle, mtime };
    }

    res.setHeader('Content-Type', 'application/javascript');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.send(bundleCache[cacheKey].content);
  } catch (e) {
    console.error('Bundle serve error:', e);
    res.status(500).send('Failed to serve bundle');
  }
});

app.use('/assets', express.static(path.join(projectRoot, 'assets'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.ttf')) {
      res.setHeader('Content-Type', 'font/ttf');
    } else if (filePath.endsWith('.png')) {
      res.setHeader('Content-Type', 'image/png');
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  },
}));

app.get('/api/qrcode', async (req, res) => {
  const host = getHostUri(req);
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https') as string;
  const expoProto = proto === 'https' ? 'exps' : 'exp';
  const expoUrl = `${expoProto}://${host}`;
  try {
    const svg = await QRCode.toString(expoUrl, {
      type: 'svg', width: 220, margin: 2,
      color: { dark: '#1B4F72', light: '#FFFFFF' },
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch { res.status(500).json({ error: 'QR generation failed' }); }
});

app.get('/api/qrcode/:platform', async (req, res) => {
  const host = getHostUri(req);
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https') as string;
  const expoProto = proto === 'https' ? 'exps' : 'exp';
  const expoUrl = `${expoProto}://${host}`;
  try {
    const svg = await QRCode.toString(expoUrl, {
      type: 'svg', width: 220, margin: 2,
      color: { dark: '#1B4F72', light: '#FFFFFF' },
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch { res.status(500).json({ error: 'QR generation failed' }); }
});

app.get('/status', (_req, res) => {
  res.send('packager-status:running');
});

app.use((req, res, next) => {
  const blocked = ['/planner-map.html', '/planner-login.html'];
  if (blocked.includes(req.path)) {
    return res.status(404).send('Not found');
  }
  next();
});
app.use(express.static(templatesDir));

app.post('/planner/login', express.urlencoded({ extended: false }), (req, res) => {
  const plannerKey = process.env.PLANNER_API_KEY;
  if (!plannerKey) {
    return res.status(503).send('<h1>Planner-åtkomst är inte konfigurerad</h1>');
  }
  const submittedToken = (req.body.token as string) || '';
  let valid = false;
  try {
    valid = submittedToken.length === plannerKey.length &&
      crypto.timingSafeEqual(Buffer.from(submittedToken), Buffer.from(plannerKey));
  } catch {
    valid = false;
  }
  if (!valid) {
    return res.redirect('/planner/map?error=1');
  }
  const sessionToken = derivePlannerSessionToken(plannerKey);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const securePart = isHttps ? '; Secure' : '';
  res.setHeader('Set-Cookie', `planner_token=${sessionToken}; HttpOnly; SameSite=Strict; Path=/${securePart}`);
  res.redirect('/planner/map');
});

app.get('/planner/map', (req, res) => {
  const plannerKey = process.env.PLANNER_API_KEY;
  if (!plannerKey) {
    return res.status(503).send('<h1>Planner-åtkomst är inte konfigurerad</h1>');
  }
  const cookieHeader = req.headers.cookie || '';
  const tokenCookie = cookieHeader.split(';').map(c => c.trim()).find(c => c.startsWith('planner_token='));
  const cookieToken = tokenCookie ? tokenCookie.slice('planner_token='.length) : '';
  const expectedSessionToken = derivePlannerSessionToken(plannerKey);
  let validSession = false;
  try {
    validSession = cookieToken.length === expectedSessionToken.length &&
      crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(expectedSessionToken));
  } catch {
    validSession = false;
  }
  if (!validSession) {
    return res.status(401).sendFile(path.join(templatesDir, 'planner-login.html'));
  }
  res.sendFile(path.join(templatesDir, 'planner-map.html'));
});

app.get('/support', (_req, res) => {
  res.sendFile(path.join(templatesDir, 'support.html'));
});

app.get('/', (req, res) => {
  try {
    const expoPlatform = req.headers['expo-platform'] as string | undefined;
    if (expoPlatform === 'ios' || expoPlatform === 'android') {
      return serveManifest(expoPlatform, req, res);
    }

    const userAgent = req.headers['user-agent'] || '';
    if (userAgent.includes('Expo') || userAgent.includes('okhttp')) {
      const platform = userAgent.includes('iPhone') || userAgent.includes('iOS') ? 'ios' : 'android';
      return serveManifest(platform as 'ios' | 'android', req, res);
    }

    const landingPath = path.join(templatesDir, 'landing-page.html');
    res.sendFile(landingPath, (err) => {
      if (err && !res.headersSent) {
        res.status(200).send(`<!DOCTYPE html><html><head><title>Traivo Go</title></head><body><h1>Traivo Go API</h1><p>Server is running.</p></body></html>`);
      }
    });
  } catch (e) {
    if (!res.headersSent) {
      res.status(200).send(`<!DOCTYPE html><html><head><title>Traivo Go</title></head><body><h1>Traivo Go API</h1><p>Server is running.</p></body></html>`);
    }
  }
});

app.use((err: any, _req: any, res: any, _next: any) => {
  console.error('[EXPRESS-ERROR]', err.message || err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

process.on('uncaughtException', (err) => {
  console.error('[CRASH-GUARD] Uncaught exception (server continues):', err.message);
  console.error(err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('[CRASH-GUARD] Unhandled rejection (server continues):', reason);
});
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  stopWebSocketBridge();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
});
process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  stopWebSocketBridge();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
});

const PORT = 5000;
server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('=============================================');
  console.log(`  TRAIVO GO SERVER — ${IS_MOCK_MODE ? 'MOCK-LAGE' : 'LIVE-LAGE'}`);
  console.log('=============================================');
  console.log(`  Port: ${PORT}`);
  if (IS_MOCK_MODE) {
    console.log('  Lage: MOCK (returnerar testdata)');
    console.log('  Tips: Satt TRAIVO_API_URL for att ansluta till Traivo One');
    if (process.env.AI_INTEGRATIONS_OPENAI_API_KEY) {
      console.warn('');
      console.warn('  [SECURITY WARNING] AI_INTEGRATIONS_OPENAI_API_KEY is set while');
      console.warn('  the server is running i MOCK mode. AI endpoints use a static');
      console.warn('  hardcoded token for auth, which is unsuitable for internet-facing');
      console.warn('  deployments with a real OpenAI key. Set TRAIVO_API_URL to enable');
      console.warn('  live token validation, or remove the OpenAI key in mock environments.');
      console.warn('');
    }
  } else {
    console.log(`  Lage: LIVE`);
    console.log(`  Backend: ${TRAIVO_API_URL}`);
  }
  console.log('=============================================');
  console.log('');

  const iosBundle = path.join(metroDir, 'ios', 'index.bundle');
  const androidBundle = path.join(metroDir, 'android', 'index.bundle');
  const hasIos = fs.existsSync(iosBundle);
  const hasAndroid = fs.existsSync(androidBundle);
  console.log(`Metro JS bundles: iOS=${hasIos}, Android=${hasAndroid}`);
  if (hasIos) console.log(`  iOS: ${(fs.statSync(iosBundle).size / 1024 / 1024).toFixed(1)} MB`);
  if (hasAndroid) console.log(`  Android: ${(fs.statSync(androidBundle).size / 1024 / 1024).toFixed(1)} MB`);
  if (!hasIos || !hasAndroid) {
    console.log('Warning: Bundles missing. Run: bash scripts/build.sh');
  }

  if (!IS_MOCK_MODE && TRAIVO_API_URL) {
    startWebSocketBridge(io, TRAIVO_API_URL);
  } else {
    console.log('[WS-BRIDGE] Ingen TRAIVO_API_URL — bridge inaktiv (mock-lage)');
  }
});

server.on('error', (err: any) => {
  console.error('Server error:', err.message);
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use`);
    process.exit(1);
  }
});

setInterval(() => {
  process.stdout.write('');
}, 15000);
