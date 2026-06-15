---
name: offlineQueue mid-flight adds
description: Why offlineQueue.processQueue must filter the live queue by processed ids instead of replacing it from a pre-await snapshot.
---

`offlineQueue.processQueue()` (artifacts/fltapp/utils/offlineQueue.ts) must remove
processed items by id from the **live** `this.queue`, never rebuild it from a
snapshot taken before the awaited network loop.

**Why:** It used to do `const toProcess = [...this.queue]; ... this.queue = failed;`.
Any action enqueued via `add()` during the awaited `apiRequest` loop lives only in
the live `this.queue`, not in the snapshot — so the trailing `this.queue = failed`
silently dropped it. This broke the batch-complete undo ("Ångra"): an undo PATCH
`{completed:false}` queued mid-flight could be lost, leaving the substep stuck
completed, and broke the FIFO `true→false` ordering guarantee that makes the
idempotent-replay model correct.

**How to apply:** Keep the pattern of tracking a `removeIds` set (items that
succeeded or hit the retry ceiling) and doing
`this.queue = this.queue.filter(item => !removeIds.has(item.id))`. `toProcess`
shares object refs with `this.queue`, so `retries` increments mutate in place and
sub-ceiling failures are retained automatically. Any future change to this drain
loop must preserve "filter live queue by id", not "assign a rebuilt array".
Concurrent `processQueue()` calls early-return on `processing`, so items added
during a pass are not drained until the next trigger (NetInfo reconnect or the next
user action) — acceptable, but if you ever need immediate draining, schedule a
follow-up pass when `this.queue.length > 0` after finishing.
