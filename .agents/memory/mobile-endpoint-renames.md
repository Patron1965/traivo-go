---
name: Mobile endpoint renames
description: Why renaming a mobile API endpoint silently diverges dev from production, and how to avoid it.
---

# Renaming a mobile API endpoint

**Heuristic:** a mobile endpoint name lives in more than one place; rename it everywhere in lockstep — both client *call sites* and client *React Query keys*, and both the mock *route path* and the mock's *upstream proxy path* — or dev and production silently disagree.

**Why:** the app calls `/api/mobile/*` and the client rewrites it to `/api/v1/mobile/*`. The mock server often serves *both* the old and new names for a route, so the dev preview keeps working even after the app and the real backend have drifted apart — the mismatch only surfaces against production. A stale React Query key is the same trap in miniature: the data fetches but a second consumer keyed on the old name never refetches. Renaming (not aliasing) the mock keeps dev honest with prod.

**How to apply:** after any rename, grep the old path across the app (calls *and* query keys) and the mock (route definition *and* its upstream proxy fetch). Probe via the proxy: a public route returns 200; auth-protected routes return 401 (auth runs before routing) — a 404 means the rename is missing somewhere.
