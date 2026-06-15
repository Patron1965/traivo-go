---
name: Offline queue is the single mutation system
description: Traivo Go has exactly one offline mutation queue (offlineQueue); useOfflineSync is a thin count subscriber; photoUploadQueue is separate by design.
---

# Offline mutation queue — one system only

`artifacts/fltapp/utils/offlineQueue.ts` is the ONE offline mutation queue (enqueue/dequeue/retry/dedupe + HTTP 409 conflict handling). Do not reintroduce a second outbox.

- `hooks/useOfflineSync.ts` is now ONLY `useOfflinePendingCount()` — a thin subscriber to `offlineQueue.subscribePending`. Keep that export name (OfflineIndicator/HomeScreen import it).
- **Why:** it previously held a dead parallel `SyncAction` outbox that nothing wrote to, so the sync indicator always showed 0 while real mutations queued in `offlineQueue`. Two systems silently diverged. Cache helpers were also tangled in that hook — they now live in `utils/offlineCache.ts`.
- `photoUploadQueue` is intentionally a SEPARATE queue (binary/multipart payloads). Never route photo uploads through `offlineQueue`.

## Conflict (409) flow
- Server mock `PATCH /orders/:id/status` returns 409 when `baseStatus`/`baseUpdatedAt` in the body differ from current and no `force`. `force:true` + `conflictResolution:'keep_mine'` bypasses. Live branch passes upstream 409 through.
- Client: a 409 in `processQueue` sets the item `state:'conflict'` (NOT retried, NOT dropped) and emits to conflict listeners. `OfflineConflictResolver` shows the modal: "Behåll mitt" (keepMine → replay with `force:true`), "Acceptera ändring" (acceptTheirs → drop item + invalidate queries), "Visa båda" (compare server vs mine). Both resolutions write an audit entry (`@offline_conflict_audit` ring buffer, max 100) + best-effort `POST /api/mobile/sync/audit`.
- Conflicted items are never silently dropped — they persist until the user resolves.

## Dedupe
- `add()` dedupes non-POST actions by `method:url` (or explicit `dedupeKey`): an existing pending item with the same key is updated in place but KEEPS its original `id`/`createdAt` so FIFO order and identity stay stable. POSTs stay distinct by default.

## AsyncStorage keys are brand-neutral ON PURPOSE
- Keys like `@offline_queue`, `@order_cache`, `@route_cache_<date>`, `@offline_conflict_audit` must NOT be renamed to a `traivo-`/`plannix-` prefix.
- **Why:** renaming the key on app upgrade orphans a field user's already-queued offline work / caches. Comments in the files warn about this too.
