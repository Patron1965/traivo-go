---
name: Socket.IO "Invalid namespace" from a base-path-suffixed URL
description: Why io() throws "Invalid namespace" when the connection URL carries a path, and why HTTP keeps working while WS breaks.
---

# Socket.IO namespace vs. the URL pathname

`socket.io-client`'s `io(url, opts)` derives the **namespace** from the
*pathname* of `url` — not from the `path` option (which is only the engine.io
HTTP route). If the server registers only the default namespace
(`io.on("connection")`), connecting to any non-root pathname yields a server
error: **"Invalid namespace"**.

Reproduced against our own server through the proxy:
- `io('http://localhost:80', {path:'/api/ws'})` → connects, `nsp=/`.
- `io('http://localhost:80/falt-app', {path:'/api/ws'})` → `"Invalid namespace"`.

## The asymmetry that makes this sneaky
HTTP calls built with `new URL(absolutePath, base)` **discard** any base path,
so REST keeps working even when the base URL has a stray path (e.g. login still
succeeds). But `io(base, …)` keeps that path as the namespace, so only the
WebSocket breaks. A working login + a WS "Invalid namespace" is the tell.

**Why it appears only in production:** the base URL is derived from Expo's
manifest `hostUri`. In dev that is `host:port` (no path); in a published
multi-artifact Replit deployment it can be `host/base-path`. Stripping only the
port (`split(':')[0]`) left the path in.

**How to apply:** the API base resolver must return a **bare origin**
(`scheme://host`) — strip path AND port (`host.split('/')[0].split(':')[0]`).
Whenever you hand a base URL to `io()`, make sure it has no pathname, or pass the
origin explicitly. The `path` option carries the engine.io mount point
(`/api/ws`) separately.
