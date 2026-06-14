---
name: Expo Go on Replit — published deployment + production mock mode
description: Why a phone in Expo Go can hit the PUBLISHED deployment (not dev Metro), and why mock-mode must not be force-disabled in production for a no-upstream demo.
---

# Expo Go (Replit): which server the phone actually talks to, and the prod mock-mode trap

## The phone may be loading the PUBLISHED deployment, not dev Metro
A QR scanned from the deployment makes Expo Go load the published bundle, whose
`hostUri` is the `*.replit.app` deploy domain — so all `/api` calls go to the
**deployed** API server, and dev-server edits never reach the phone.

**How to apply:** when a device misbehaves but dev logs show no device traffic,
suspect it is on the published deploy. Test the deployed endpoint directly
(`fetch https://<app>.replit.app/api/v1/...`) before touching dev code. A real
error JSON returned in the *response body* (e.g. a localized "could not reach
server" string with `success:false`) means the bug is server-side, not
connectivity — health 200 + login 503 is the tell.

## Never force mock mode OFF in production for a no-upstream demo
The mock/live gate must depend purely on whether an upstream URL is configured
(`TRAIVO_API_URL`/`PLANNIX_API_URL`/`KINAB_API_URL`) plus the `*_MOCK_MODE`
flags — in dev AND prod. A `NODE_ENV==='production' ? false : ...` override made
the published demo skip the mock branch, fetch an empty upstream URL, and return
503 on every login while health (which never touches upstream) stayed 200.

**Why:** the whole app is a mock demo with no upstream anywhere; a hard prod
override silently breaks login only on the deployment, which is exactly what end
users hit. Keep all mock-mode gates consistent across files (proxyHelper +
requireAuth) so a single configured upstream can't put some routes live while
others stay mock.

## getApiUrl host resolution (still true)
Both the main `*.replit.dev` and the `*.expo.*` packager domain proxy `/api`.
`getApiUrl()` uses the manifest `hostUri` as-is; the localhost native fallback is
only a last resort. A fix that depends on bundle contents requires a fresh bundle
(dev: reload Metro; prod: re-publish) before it reaches the device.
