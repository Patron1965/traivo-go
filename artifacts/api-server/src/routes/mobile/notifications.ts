// @ts-nocheck
import { Router } from 'express';
import crypto from 'crypto';
import { MOCK_NOTIFICATIONS_LEGACY, MOCK_NOTIFICATIONS, MOCK_TOKEN, MOCK_RESOURCE, MOCK_TEAM } from './mockData';
import { IS_MOCK_MODE, plannixFetch, getAuthHeader } from './proxyHelper';

const router = Router();

router.get('/notifications/count', async (req, res) => {
  if (IS_MOCK_MODE) {
    const unread = MOCK_NOTIFICATIONS_LEGACY.filter(n => !n.isRead).length;
    res.json({ count: unread });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/notifications/count', { method: 'GET', headers: getAuthHeader(req) });
    res.status(status).json(data);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'unknown';
    console.error('[LIVE] Notifications count proxy error:', msg);
    res.status(503).json({ error: 'Kunde inte hämta antal aviseringar. Försök igen.' });
  }
});

router.get('/notifications', async (req, res) => {
  if (IS_MOCK_MODE) {
    const unreadCount = MOCK_NOTIFICATIONS.filter(n => !n.read).length;
    res.json({ notifications: MOCK_NOTIFICATIONS, unreadCount });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/notifications', { headers: getAuthHeader(req) });
    res.status(status).json(data);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'unknown';
    console.error('Notifications fetch error:', msg);
    res.status(503).json({ error: 'Kunde inte hämta aviseringar.' });
  }
});

router.post('/notifications/:id/read', async (req, res) => {
  if (IS_MOCK_MODE) {
    const id = parseInt(req.params.id);
    const notif = MOCK_NOTIFICATIONS.find(n => n.id === id);
    if (notif) notif.read = true;
    res.json({ success: true });
    return;
  }
  try {
    const { status, data } = await plannixFetch(`/api/mobile/notifications/${req.params.id}/read`, {
      method: 'POST', headers: getAuthHeader(req),
    });
    res.status(status).json(data);
  } catch (error: unknown) {
    res.status(503).json({ error: 'Kunde inte markera som läst.' });
  }
});

router.get('/notifications/unread-count', async (req, res) => {
  if (IS_MOCK_MODE) {
    const unreadCount = MOCK_NOTIFICATIONS.filter(n => !n.read).length;
    res.json({ success: true, unreadCount });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/notifications/unread-count', { headers: getAuthHeader(req) });
    res.status(status).json(data);
  } catch (error: unknown) {
    res.status(503).json({ error: 'Kunde inte hamta antal olasta.' });
  }
});

router.post('/notifications/read-all', async (req, res) => {
  if (IS_MOCK_MODE) {
    MOCK_NOTIFICATIONS.forEach(n => { n.read = true; });
    res.json({ success: true, count: MOCK_NOTIFICATIONS.length });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/notifications/read-all', {
      method: 'POST', headers: getAuthHeader(req),
    });
    res.status(status).json(data);
  } catch (error: unknown) {
    res.status(503).json({ error: 'Kunde inte markera alla som lästa.' });
  }
});

const wsTokens = new Map<string, { resourceId: string; tenantId: string; allowedTeamIds: string[]; createdAt: number }>();

router.post('/notifications/token', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Autentisering krävs' });
  }

  let resourceId: string;
  let tenantId: string;
  let allowedTeamIds: string[] = [];

  if (IS_MOCK_MODE) {
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    if (bearerToken !== MOCK_TOKEN) {
      return res.status(401).json({ error: 'Ogiltig autentiseringstoken' });
    }
    resourceId = String(MOCK_RESOURCE.id);
    tenantId = String(MOCK_RESOURCE.tenantId || 'plannix-demo');
    const mockTeamId = String(MOCK_TEAM.id || '');
    if (mockTeamId) {
      allowedTeamIds = [mockTeamId];
    }
  } else {
    try {
      const { status, data } = await plannixFetch('/api/mobile/me', {
        method: 'GET',
        headers: getAuthHeader(req),
      });
      if (status !== 200 || !data) {
        return res.status(401).json({ error: 'Ogiltig autentiseringstoken' });
      }
      const resource = data.resource || data;
      resourceId = String(resource.id || resource.resourceId || '');
      tenantId = String(resource.tenantId || '');
      if (!resourceId) {
        return res.status(401).json({ error: 'Kunde inte fastställa resursidentitet' });
      }
      const teamId = resource.teamId || resource.currentTeamId;
      if (teamId) {
        allowedTeamIds = [String(teamId)];
      }
      if (Array.isArray(resource.teamIds)) {
        const extra = resource.teamIds.map(String);
        allowedTeamIds = Array.from(new Set([...allowedTeamIds, ...extra]));
      }
    } catch (err: any) {
      console.error('[WS-TOKEN] Auth validation error:', err.message);
      return res.status(503).json({ error: 'Kunde inte verifiera autentisering. Försök igen.' });
    }
  }

  const token = crypto.randomUUID();
  wsTokens.set(token, { resourceId, tenantId, allowedTeamIds, createdAt: Date.now() });
  setTimeout(() => wsTokens.delete(token), 60000);
  res.json({ token });
});

export { router as notificationsRouter, wsTokens };
