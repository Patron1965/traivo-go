// @ts-nocheck
import { Router } from 'express';
import { MOCK_RESOURCE, getMockWorkSession, getMockWorkSessionEntries, setMockWorkSession, setMockWorkSessionEntries } from './mockData';
import { IS_MOCK_MODE, plannixFetch, getAuthHeader } from './proxyHelper';

const router = Router();

function enrichSession(session: any) {
  if (!session) return null;
  const entries = getMockWorkSessionEntries().filter((e: any) => e.sessionId === session.id);
  let totalPausedSeconds = 0;
  for (const e of entries) {
    if (e.entryType === 'break' || e.entryType === 'rest') {
      if (typeof e.durationMinutes === 'number') {
        totalPausedSeconds += e.durationMinutes * 60;
      } else if (e.startTime && e.endTime) {
        totalPausedSeconds += Math.max(0, Math.floor((new Date(e.endTime).getTime() - new Date(e.startTime).getTime()) / 1000));
      }
    }
  }
  if (session.status === 'paused' && session.pausedAt) {
    totalPausedSeconds += Math.max(0, Math.floor((Date.now() - new Date(session.pausedAt).getTime()) / 1000));
  }
  return {
    ...session,
    startedAt: session.startedAt,
    totalPausedSeconds,
    entries,
  };
}

function normalizeLiveSession(raw: any): any {
  if (!raw || typeof raw !== 'object') return raw;
  const session = raw.session && typeof raw.session === 'object' ? raw.session : raw;
  const startedAt = session.startedAt || session.started_at || session.startTime || session.start_time || null;
  const entries = Array.isArray(session.entries)
    ? session.entries
    : Array.isArray(session.work_session_entries)
      ? session.work_session_entries
      : Array.isArray(raw.entries) ? raw.entries : [];
  let totalPausedSeconds: number;
  if (typeof session.totalPausedSeconds === 'number') {
    totalPausedSeconds = session.totalPausedSeconds;
  } else if (typeof session.total_paused_seconds === 'number') {
    totalPausedSeconds = session.total_paused_seconds;
  } else if (typeof session.totalBreakMinutes === 'number') {
    totalPausedSeconds = session.totalBreakMinutes * 60;
  } else {
    totalPausedSeconds = 0;
    for (const e of entries) {
      if (e?.entryType === 'break' || e?.entryType === 'rest') {
        if (typeof e.durationMinutes === 'number') totalPausedSeconds += e.durationMinutes * 60;
        else if (e.startTime && e.endTime) totalPausedSeconds += Math.max(0, Math.floor((new Date(e.endTime).getTime() - new Date(e.startTime).getTime()) / 1000));
      }
    }
    if (session.status === 'paused' && (session.pausedAt || session.paused_at)) {
      totalPausedSeconds += Math.max(0, Math.floor((Date.now() - new Date(session.pausedAt || session.paused_at).getTime()) / 1000));
    }
  }
  const enriched = { ...session, startedAt, totalPausedSeconds, entries };
  if (raw.session) return { ...raw, session: enriched };
  return enriched;
}

router.post('/work-sessions/start', async (req, res) => {
  if (IS_MOCK_MODE) {
    const session = {
      id: 'ws-' + Date.now(),
      resourceId: MOCK_RESOURCE.id,
      teamId: req.body.teamId || null,
      status: 'active',
      startedAt: new Date().toISOString(),
      pausedAt: null,
      endedAt: null,
      notes: req.body.notes || '',
      totalWorkMinutes: 0,
      totalBreakMinutes: 0,
    };
    setMockWorkSession(session);
    setMockWorkSessionEntries([]);
    res.json({ success: true, session: enrichSession(session) });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/work-sessions/start', { method: 'POST', headers: getAuthHeader(req), body: JSON.stringify(req.body) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte starta arbetspass.' }); }
});

router.get('/work-sessions/active', async (req, res) => {
  if (IS_MOCK_MODE) {
    res.json({ session: enrichSession(getMockWorkSession()) });
    return;
  }
  try {
    const { status, data } = await plannixFetch('/api/mobile/work-sessions/active', { method: 'GET', headers: getAuthHeader(req) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte hämta aktivt arbetspass.' }); }
});

router.post('/work-sessions/:id/stop', async (req, res) => {
  if (IS_MOCK_MODE) {
    const session = getMockWorkSession();
    if (session && session.id === req.params.id) {
      session.status = 'completed';
      session.endedAt = new Date().toISOString();
      setMockWorkSession(session);
    }
    res.json({ success: true, session: enrichSession(getMockWorkSession()) });
    return;
  }
  try {
    const { status, data } = await plannixFetch(`/api/mobile/work-sessions/${req.params.id}/stop`, { method: 'POST', headers: getAuthHeader(req) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte avsluta arbetspass.' }); }
});

router.post('/work-sessions/:id/pause', async (req, res) => {
  if (IS_MOCK_MODE) {
    const session = getMockWorkSession();
    if (session && session.id === req.params.id) {
      session.status = 'paused';
      session.pausedAt = new Date().toISOString();
      setMockWorkSession(session);
    }
    res.json({ success: true, session: enrichSession(getMockWorkSession()) });
    return;
  }
  try {
    const { status, data } = await plannixFetch(`/api/mobile/work-sessions/${req.params.id}/pause`, { method: 'POST', headers: getAuthHeader(req) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte pausa arbetspass.' }); }
});

router.post('/work-sessions/:id/resume', async (req, res) => {
  if (IS_MOCK_MODE) {
    const session = getMockWorkSession();
    if (session && session.id === req.params.id) {
      if (session.pausedAt) {
        const pauseSeconds = Math.max(0, Math.floor((Date.now() - new Date(session.pausedAt).getTime()) / 1000));
        const breakEntry = {
          id: 'wse-' + Date.now(),
          sessionId: session.id,
          entryType: 'break' as const,
          startTime: session.pausedAt,
          endTime: new Date().toISOString(),
          durationMinutes: Math.round(pauseSeconds / 60),
          createdAt: new Date().toISOString(),
        };
        const entries = getMockWorkSessionEntries();
        entries.push(breakEntry);
        setMockWorkSessionEntries(entries);
      }
      session.status = 'active';
      session.pausedAt = null;
      setMockWorkSession(session);
    }
    res.json({ success: true, session: enrichSession(getMockWorkSession()) });
    return;
  }
  try {
    const { status, data } = await plannixFetch(`/api/mobile/work-sessions/${req.params.id}/resume`, { method: 'POST', headers: getAuthHeader(req) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte återuppta arbetspass.' }); }
});

router.post('/work-sessions/:id/entries', async (req, res) => {
  if (IS_MOCK_MODE) {
    const entry = { id: 'wse-' + Date.now(), sessionId: req.params.id, ...req.body, createdAt: new Date().toISOString() };
    const entries = getMockWorkSessionEntries();
    entries.push(entry);
    setMockWorkSessionEntries(entries);
    res.json({ success: true, entry });
    return;
  }
  try {
    const { status, data } = await plannixFetch(`/api/mobile/work-sessions/${req.params.id}/entries`, { method: 'POST', headers: getAuthHeader(req), body: JSON.stringify(req.body) });
    if (status === 200) { res.status(status).json(normalizeLiveSession(data)); return; }
    res.status(status).json(data);
  } catch (error: any) { res.status(503).json({ error: 'Kunde inte logga tidspost.' }); }
});

export { router as workSessionsRouter };
