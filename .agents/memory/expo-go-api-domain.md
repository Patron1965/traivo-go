---
name: Expo Go API domain resolution on Replit
description: How getApiUrl resolves the backend host in Expo Go, the .expo. packager subdomain, and the localhost fallback footgun.
---

# Expo Go → API host resolution (Replit)

On Replit there are two public domains for an Expo artifact:
- main dev domain: `<id>.<region>.replit.dev` — shared proxy, routes `/api` to the API server.
- packager domain: `<id>.expo.<region>.replit.dev` — set via `EXPO_PACKAGER_PROXY_URL` so the phone can reach Metro.

**Verified:** BOTH domains proxy `/api` to the API server (same 200 + `x-plannix-mock` response). So sending API calls to the `.expo.` host is NOT inherently broken — the shared proxy still routes `/api` there.

`getApiUrl()` precedence (fltapp `lib/query-client.ts`): manifest `hostUri` → `EXPO_PUBLIC_DOMAIN` → web `window.location.origin` → native `http://localhost:5000`.

**Real footgun:** the native fallback `http://localhost:5000` resolves to the *phone itself*, so if `hostUri` is `localhost` (the dev script uses `expo start --localhost`) AND `EXPO_PUBLIC_DOMAIN` wasn't inlined into the bundle, a real device gets a connection error that surfaces as the Swedish "could not reach login server" paraphrase. `EXPO_PUBLIC_*` vars are inlined at Metro bundle time, so a fresh bundle from the running dev workflow has the main domain; a stale cached bundle may not.

**Diagnostic tell:** if Expo Go shows OLD UI, it is running a stale cached bundle — reload (shake → Reload, or reopen the Metro URL) before chasing server bugs. Restarting the fltapp workflow gives a clean Metro + fresh `EXPO_PUBLIC_DOMAIN`.

**Why:** spent a whole pass theorizing the `.expo.` domain didn't proxy `/api`; an external curl to both domains proved it does. The actual variable is bundle freshness + the localhost native fallback, not the subdomain.
