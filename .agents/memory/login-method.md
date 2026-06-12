---
name: Traivo Go login method
description: Why Traivo Go's mobile login is intentionally single email+PIN only, and the biometric re-login contract.
---

# Traivo Go login = email + PIN only (+ biometric re-login)

Traivo Go (artifacts/fltapp) deliberately exposes a SINGLE login method in the UI:
**e-post + PIN-kod** (PIN = 4–6 digits). Biometric (Face ID / fingerprint) is offered
only as a quick re-login for returning users, not as a separate primary method.

**Rule:** Do NOT re-introduce login alternatives (no "PIN-only" tab, no separate
username/password form, no SSO tab) unless the user explicitly asks. Keep it one form.

**Why:** Traivo One's `/api/mobile/login` accepts only `{email,pin}` OR `{username,password}`.
A PIN-only login has no user identifier, so it was invalid and was removed. The user asked
for "enkel och tydlig / säker och inte flera alternativ" (simple, clear, secure, not multiple
alternatives) and chose email+PIN + biometric.

**AuthContext.login contract:** signature is `login(username, password, pin?, email?)`.
Body routes by presence: `email && pin ? {email,pin} : {username,password}`. The
username/password branch is now dead code (no UI caller) but is intentionally KEPT to match
Traivo One's two accepted shapes — do not delete it without a reason.

**Biometric re-login contract:** SecureStore must hold BOTH `saved_email` and `saved_pin`.
All biometric paths (mount auto-login, manual trigger) require BOTH before calling
`login('', '', savedPin, savedEmail)`. The enable-biometric prompt only shows when NEITHER
key is stored. When biometric was already enabled (either key present), a successful manual
email+PIN login refreshes BOTH keys — this self-heals legacy state (users with only
`saved_pin` from the old PIN-only flow get `saved_email` written automatically on their next
manual login, restoring biometric with no explicit re-enable) and keeps stored credentials
fresh after a PIN change. Never gate the enable-prompt on `saved_pin` alone — that re-creates
the lockout for partial-state users.
