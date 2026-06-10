---
name: Mobile endpoint renames
description: Renaming a mobile API endpoint requires updating it in 4 coordinated places or dev/live silently diverge.
---

# Renaming a mobile API endpoint

When an `/api/mobile/*` endpoint name changes (to match the real Traivo One backend), update it in **all four** places or something breaks:

1. App hook's `apiRequest(...)` call (e.g. `useAppConfig.ts`, `usePreferences.ts`).
2. App React Query `queryKey` for that endpoint (stale key = badge/list never refetches; e.g. `useNotifications.ts` had both a direct call AND a `useUnreadCount` queryKey).
3. Mock route path in `artifacts/api-server/src/routes/mobile/*.ts` — otherwise dev preview 404s.
4. The mock's `plannixFetch('/api/mobile/...')` **upstream** path inside that same handler — otherwise live (non-mock) proxy mode hits the wrong real endpoint.

**Why:** app calls `/api/mobile/*`; query-client's `toV1Path` rewrites to `/api/v1/mobile/*`. The mock server serves both old and new names for some routes, which masks app/mock drift — dev can keep working while the real backend rejects the old name. The fix is to rename, not alias, so dev matches production.

**How to apply:** after any mobile endpoint rename, grep the old path across `artifacts/fltapp` (calls + queryKeys) and `artifacts/api-server/src` (route path + plannixFetch upstream). Probe via proxy: a public route returns 200; auth-protected routes return 401 (auth runs before routing) rather than 404 when the route exists.
