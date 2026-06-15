// @ts-nocheck
import { Router } from 'express';
import {
  IS_MOCK_MODE, plannixFetch, getAuthHeader,
} from './proxyHelper';

interface SyncAction {
  clientId: string;
  type: string;
  payload: Record<string, unknown>;
}

const router = Router();

router.post('/sync', async (req, res) => {
  if (IS_MOCK_MODE) {
    const { actions } = req.body;
    if (!Array.isArray(actions)) { res.status(400).json({ error: 'actions måste vara en array' }); return; }
    const results = actions.map((action: SyncAction) => ({ clientId: action.clientId, success: true, serverTimestamp: new Date().toISOString() }));
    res.json({ success: true, results });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/sync', {
      method: 'POST', headers: getAuthHeader(req), body: JSON.stringify(req.body),
    });
    res.status(status).json(data);
  } catch { res.status(503).json({ error: 'Synkronisering misslyckades.' }); }
});

router.get('/sync/status', async (_req, res) => {
  res.json({ lastSync: new Date().toISOString(), pendingActions: 0 });
});

// Revisionslogg för lösta offline-konflikter (Behåll mitt / Acceptera ändring).
// Bästa-möjliga: i mock loggar vi bara; live proxas men får aldrig fälla klienten.
router.post('/sync/audit', async (req, res) => {
  const { entityType, entityId, actionLabel, resolution, reason, clientAuditId } = req.body || {};
  const auditId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (IS_MOCK_MODE) {
    req.log?.info?.(
      { entityType, entityId, actionLabel, resolution, reason, clientAuditId },
      '[offline-conflict-audit]',
    );
    res.json({ success: true, auditId });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/sync/audit', {
      method: 'POST', headers: getAuthHeader(req), body: JSON.stringify(req.body),
    });
    res.status(status).json(data);
  } catch {
    res.json({ success: true, auditId, persisted: false });
  }
});

export { router as syncRouter };
