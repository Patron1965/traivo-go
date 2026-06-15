---
name: Optimistic + offline-queue submit invalidation rule
description: When a mobile submit screen does optimistic cache update + offlineQueue fallback, do not invalidate the order/list queries on the queued (offline/retryable) path.
---

# Optimistic completion + offline queue: don't invalidate on the queued path

For Traivo Go submit/complete screens (OrderSummary, BatchComplete, and any future
"klarmarkera"/submit flow) that optimistically write the new status to the React
Query cache and fall back to `utils/offlineQueue` on retryable/network errors:

- On the **success** path (server PATCH applied), invalidate freely — the refetch
  returns the new truth.
- On the **queued/offline** path, the PATCH has NOT been applied server-side. If you
  invalidate the order detail (`/api/mobile/v2/orders/:id`), `my-orders`, or
  `summary` keys, the immediate refetch returns the OLD status and overwrites the
  optimistic value — the UI visibly reverts and the user can re-trigger a duplicate
  completion. So: keep the optimistic cache, enqueue + `processQueue()`, and skip
  invalidation until the queue replay succeeds.

**Why:** the requirement is "status reflects immediately"; the mock `/sync` is a
no-op and offline replay is async, so the optimistic cache is the only thing holding
the completed state until the real endpoint replays.

**How to apply:** mirror the success-path invalidation set only in the success
branch; in the retryable branch do `offlineQueue.add(...)` + `processQueue()` +
user feedback + navigate, with NO invalidation. Hard 4xx still reverts + alerts.
