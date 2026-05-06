# Threat Model

## Project Overview

Plannix GO is a React Native / Expo mobile application for field workers (drivers and technicians) in waste-management and logistics operations. The app talks to an Express server that serves as both a mobile API and a proxy to upstream Plannix services, while also handling local websocket fan-out, local PostgreSQL-backed features, route calculations, push-token storage, AI-assisted chat/transcription/image analysis, and mobile bundle delivery.

Production users are field workers using mobile bearer tokens to access order data, team information, notifications, GPS features, customer sign-off flows, deviation reporting, and AI tools. The deployment also exposes a browser-based planner map that consumes live operational data and uses a planner API credential for access. In production, the browser/mobile client is untrusted and every identifier or payload it sends must be treated as attacker-controlled.

## Assets

- **User accounts and bearer tokens** — mobile login tokens authorize access to worker identity, assigned orders, team data, and operational actions. Token theft enables account takeover and downstream API use.
- **Planner access credential and session cookie** — planner access is guarded by `PLANNER_API_KEY` and an `HttpOnly` planner cookie. Exposure or misuse would grant access to tenant-wide operational data in the planner surface.
- **Operational work-order data** — orders, customer names, addresses, notes, articles, execution status, team assignments, and signatures are operationally sensitive and often contain customer/business data.
- **Precise location and telemetry** — live positions, historical route data, online status, and route metrics reveal worker movements and customer visit patterns.
- **User-generated evidence** — deviation photos, inspection photos, sign-off artifacts, and audio submitted for transcription may contain sensitive customer-site information.
- **Push notification tokens** — Expo push tokens can be abused for unwanted notification delivery or used to disrupt/track users if bound to the wrong account.
- **Third-party API secrets and quota** — OpenAI and Geoapify access are server-held resources whose unauthorized use can create cost, service degradation, or data-handling risk.
- **Local PostgreSQL data** — local tables such as push tokens, time entries, route feedback, inspection photos, driver locations, and location history are trusted server-side data stores and must not be writable/readable across users without authorization.
- **Deployment and runtime metadata** — internal filesystem paths, manifest metadata, and environment fingerprints should not be exposed publicly unless a client truly needs them.

## Trust Boundaries

- **Mobile client to Express API** — the client is fully untrusted. All authentication, authorization, identity binding, and input validation must happen server-side.
- **Route-local auth boundary** — the current Express layout mounts `mobileRoutes`, `plannerRoutes`, and `aiRoutes` without a shared authentication middleware, so each locally implemented handler must be reviewed as if it were directly internet-reachable unless it explicitly enforces auth itself.
- **Express API to upstream Plannix APIs** — the proxy forwards user bearer tokens to upstream services. Local endpoints that do not delegate upstream must still enforce the same identity and authorization guarantees.
- **Express API to local PostgreSQL** — local tables are directly writable/readable by the Node server. Any missing auth on these routes becomes direct data tampering or disclosure.
- **Express API to third-party APIs** — AI and routing endpoints spend server-held API keys. Public reachability or missing abuse controls can turn the server into a cost and quota exhaustion proxy.
- **Websocket boundary** — realtime events cross from server to clients via Socket.IO rooms keyed by resource, tenant, and team identifiers. Room membership and event fan-out must be bound to authenticated identity and least privilege, not broad tenant membership by default.
- **Planner browser boundary** — the `/planner/map` surface is a browser-executed planner interface protected by a bearer key or `HttpOnly` cookie. Any mobile-controlled value that reaches this page must be treated as untrusted DOM input, but the planner credential itself should never be exposed to page JavaScript.
- **Public vs authenticated surfaces** — health/version/app bundle/manifest/assets may be public, but user-specific mobile data, telemetry, notifications, and actions must require authenticated sessions and per-user scoping.
- **Internal/dev vs production boundary** — mock mode and `__DEV__` helpers are not production findings unless they are reachable in production. Dist artifacts, Expo dev helpers, and test-only hooks are lower priority unless they influence live server behavior.

## Scan Anchors

- **Production entry points:** `server/app.ts`, `server/routes/mobile/**`, `server/routes/ai.ts`, `server/routes/planner.ts`, websocket handlers in `server/app.ts`, and `server/websocketBridge.ts`.
- **Highest-risk code areas:** websocket token issuance in `server/routes/mobile/notifications.ts`, realtime room join and broadcast logic in `server/app.ts` and `server/websocketBridge.ts`, Geoapify-backed helpers in `server/routes/mobile/routing.ts` and `server/routes/mobile/orders.ts`, local DB-backed handlers in `server/routes/mobile/misc.ts`, and planner telemetry routes/templates in `server/routes/planner.ts` and `server/templates/planner-map.html`.
- **Public surfaces:** `/api/version`, health/status, bundle/manifest/assets, and any route lacking explicit auth checks.
- **Authenticated surfaces:** most `/api/v1/mobile/**` routes, planner APIs behind `plannerAuthMiddleware`, and websocket sessions created from `/api/v1/mobile/notifications/token`.
- **Dev-only areas to usually ignore:** `dist*`, `.expo`, tests, attached assets, and `__DEV__` web-only branding hooks unless production reachability is shown.

## Threat Categories

### Spoofing

This application relies on bearer tokens from the mobile client, but local Express features still consume client-supplied identifiers such as `resourceId`, `teamId`, `tenantId`, and `driverId`. The system must derive the acting principal from a verified token on every protected HTTP and websocket action and must reject any attempt to claim another worker or team by parameter manipulation.

### Tampering

Field workers can update statuses, upload evidence, submit telemetry, and write route feedback or push-token registrations. These writes matter operationally and can affect dispatching, notifications, and audit trails. All state-changing endpoints must validate input shape and must scope writes to the authenticated worker or explicitly authorized team so one user cannot alter another worker’s status, device bindings, GPS records, or local server-side records.

### Information Disclosure

The app handles customer names, addresses, order notes, team state, notifications, signatures, photos, and precise GPS data. Realtime channels are especially sensitive because broad fan-out can leak cross-user operational data quickly, while public manifest and bundle-related routes can accidentally disclose deployment metadata that helps attackers fingerprint the system. The system must ensure that telemetry and operational events are disclosed only to the intended authenticated worker or explicitly authorized team, and that public metadata endpoints do not reveal unnecessary internal paths or runtime details.

### Denial of Service

Several endpoints proxy to paid or resource-intensive third-party services (AI inference, transcription, image analysis, route planning) and some routes write directly to local storage or databases. Authentication alone is not enough: any endpoint that spends server-held quota or triggers expensive fan-out must also have abuse controls such as rate limits, concurrency caps, caching, timeouts, or per-user quotas. Otherwise a normal field-worker account can burn shared API allowance, increase costs, or degrade route and realtime features for everyone.

### Elevation of Privilege

The main privilege-separation risks are broken access control and identity confusion inside the Express and websocket layers: a caller could attempt to subscribe to other workers’ events, register another driver’s push token, read local time/location records, or trigger server-side actions using arbitrary IDs. The system must enforce per-user or per-team authorization on all local routes and realtime channels and must ensure that resource-scoped events do not become tenant-wide by default.
