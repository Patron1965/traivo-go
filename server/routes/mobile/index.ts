import { Router, Request, Response, NextFunction } from 'express';
import { IS_MOCK_MODE, PLANNIX_API_URL, plannixFetch } from './proxyHelper';
import { MOCK_ORDERS, MOCK_TOKEN, MOCK_RESOURCE } from './mockData';
import { authRouter } from './auth';
import { teamsRouter } from './teams';
import { ordersRouter } from './orders';
import { workSessionsRouter } from './workSessions';
import { notificationsRouter } from './notifications';
import { syncRouter } from './sync';
import { routingRouter } from './routing';
import { miscRouter } from './misc';
import { urgentJobsRouter } from './urgentJobs';
import { brandingRouter } from './branding';

const router = Router();

router.use((req, _res, next) => {
  const mode = IS_MOCK_MODE ? 'MOCK' : 'LIVE';
  console.log(`[${mode}] ${req.method} ${req.baseUrl}${req.path}`);
  next();
});

router.use((_req, res, next) => {
  if (IS_MOCK_MODE) {
    res.setHeader('X-Plannix-Mock', 'true');
    const originalJson = res.json.bind(res);
    res.json = function (body: unknown) {
      if (body && typeof body === 'object' && !Array.isArray(body)) {
        (body as Record<string, unknown>)._mock = true;
      }
      return originalJson(body);
    };
  }
  next();
});

router.get('/server-mode', (_req, res) => {
  res.json({
    mode: IS_MOCK_MODE ? 'mock' : 'live',
    backendUrl: IS_MOCK_MODE ? null : PLANNIX_API_URL,
  });
});

router.use(authRouter);
router.use(brandingRouter);

async function requireMobileAuth(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Autentisering krävs' });
  }

  if (IS_MOCK_MODE) {
    const token = auth.slice(7).trim();
    if (token !== MOCK_TOKEN) {
      return res.status(401).json({ success: false, error: 'Ogiltig token' });
    }
    res.locals.mobileResourceId = String(MOCK_RESOURCE.id);
    res.locals.mobileResourceName = String(MOCK_RESOURCE.name);
    res.locals.mobileVehicleRegNo = String(MOCK_RESOURCE.vehicleRegNo || '');
    return next();
  }

  try {
    const { status, data } = await plannixFetch('/api/mobile/me', {
      method: 'GET',
      headers: { 'Authorization': auth },
    });
    if (status !== 200) {
      return res.status(401).json({ success: false, error: 'Ogiltig eller utgången token' });
    }
    const resource = data.resource || data;
    const resourceId = String(resource.id || resource.resourceId || '');
    if (!resourceId) {
      return res.status(401).json({ success: false, error: 'Kunde inte identifiera resursen' });
    }
    res.locals.mobileResourceId = resourceId;
    res.locals.mobileResourceName = String(resource.name || 'Okänd');
    res.locals.mobileVehicleRegNo = String(resource.vehicleRegNo || '');
    return next();
  } catch {
    return res.status(503).json({ success: false, error: 'Kunde inte verifiera autentisering. Försök igen.' });
  }
}

router.use(requireMobileAuth);

router.use(teamsRouter);
router.use(ordersRouter);
router.use(workSessionsRouter);
router.use(notificationsRouter);
router.use(syncRouter);
router.use(routingRouter);
router.use(miscRouter);
router.use(urgentJobsRouter);

export { router as mobileRoutes, MOCK_ORDERS };
