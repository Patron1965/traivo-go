---
name: Trusted-device lock (biometric + PIN gate)
description: How the "logga in en gång" trusted-device lock works in fltapp and the AppState/biometric gotchas that constrain it.
---

# Trusted-device lock (Traivo Go / fltapp)

The driver logs in once (email + PIN); the device then stays signed in
indefinitely. Entry is gated behind a biometric (PIN fallback) unlock on every
cold start and on resume after the app was backgrounded past a threshold
(currently 5 min). Lives in `context/AuthContext.tsx` + `components/AppLock.tsx`,
with token/PIN persisted via `lib/secure-session.ts`.

## Rules that must hold (don't regress these)

- **A restored session ALWAYS starts locked**, even with no biometric hardware
  (e.g. web). The PIN fallback is the only thing protecting an *already-unlocked*
  phone from someone opening the app. Never auto-unlock a restored session.
- **Set the lock state BEFORE `isLoading` flips to false** during startup, or the
  home screen flashes before the lock overlay mounts.
- **Two-layer foreground gate:** an immediate *privacy cover* on
  `inactive`/`background` (hides the OS app-switcher snapshot), and a *full lock*
  decided on `active` based on elapsed background time. On `active`, set the lock
  (if elapsed > threshold) and drop the cover in the same handler so React
  batches them — the lock overlay is mounted before the cover is removed, so no
  authenticated frame ever flashes.
  **Why:** requirement is "block unauthorized access even on an unlocked phone",
  and an app-switcher snapshot leak counts as exposure.

## Gotcha: biometric prompt fires an AppState transition

On native, `expo-local-authentication`'s `authenticateAsync()` puts the app into
`inactive` while the system prompt is up, then back to `active`. Any
background/foreground lock timer will see this as a (very short) backgrounding.
This is harmless ONLY because `unlock()` clears the backgrounded-at timestamp, so
the subsequent `active` event computes ~0 elapsed and does not re-lock. If you
add new AppState-driven logic, account for the biometric prompt being an
`inactive`→`active` round-trip, not a real backgrounding.

## Logout = full device revoke

`logout()` clears BOTH the session and the saved credentials (email/PIN) so a
lost/handed-off device can be cut off and cannot silently re-login. Don't reduce
logout to just dropping the token.
