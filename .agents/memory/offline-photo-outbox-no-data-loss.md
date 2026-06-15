---
name: Offline photo outbox — no data loss on auth/upstream failures
description: Why the file-backed photo outbox must not delete queued uploads on batch-level 401/403/503, and why the server access check is tri-state.
---

# Offline photo/upload outbox: don't drop on transient failures

When an offline upload outbox retries a batch POST, a batch-level thrown error
(HTTP status on the whole request) must be treated as **transient**, never
permanent. Only drop a queued item permanently when:
- the server returns an **explicit per-item validation error** (in the 200-with-errors body), or
- the local cached file is missing/unreadable, or
- the item exhausts the retry cap.

**Why:** an expired token (401), a revoked-vs-temporary access ambiguity (403),
or a transient upstream-access-check outage all surface as batch-level throws.
Deleting the local file on those is silent data loss — the field user's photos
vanish before a reconnect/reauth can upload them. This violates the
"offline upload with no data loss" requirement.

**How to apply (server side, makes the client decision possible):** the order
access check (`verifyOrderAccess`) is **tri-state** — `true` / `false` /
`'unknown'`. In live mode it maps upstream 200→true, 401/403/404→false, and
any other status or a thrown fetch (network/5xx) →`'unknown'`. Every caller must
map `'unknown'`→**503** (retryable), `false`→403, `true`→proceed. Returning 403
for an upstream outage would make the outbox think access was permanently denied.
Because `'unknown'` is a truthy string, a bare `if (!hasAccess)` check silently
grants access — every caller must branch on `=== 'unknown'` explicitly.

**Validation:** the upload endpoint validates clientId/taskRef/contextLabel
lengths against the **exact** `order_photos` varchar widths (client_id 100,
task_ref 255, context_label 255) so a value can't pass validation yet overflow
the column on INSERT and turn one bad photo into a batch-wide 500.
