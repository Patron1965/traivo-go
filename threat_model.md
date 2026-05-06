# Threat Model

## Project Overview

Plannix GO is a React Native / Expo mobile application for field workers (drivers and technicians) in waste-management and logistics operations. The app talks to an Express server that serves as both a mobile API and a proxy to upstream Plannix services, while also handling local websocket fan-out, local PostgreSQL-backed features, route calculations, push-token storage, AI-assisted chat/transcription/image analysis, and mobile bundle delivery.

Production users are field workers using mobile bearer tokens to access order data, team information, notifications, GPS features, customer sign-off flows, deviation reporting, and AI tools. The deployment also exposes a browser-based planner map that consumes live operational data and uses a planner API credential for access. In production, the browser/mobile client is untrusted and every identifier or payload it sends must be treated as attacker-controlled.

## Assets

- **User accounts and bearer tokens** — mobile login tokens authorize access to worker identity, assigned orders, team data, and operational actions. Token theft enables account takeover and downstream API use.
- **Operational work-order data** — orders, customer names, addresses, notes, articles, execution status, team assignments, and signatures are operationally sensitive and often contain customer/business data.
- **Precise location and telemetry** — live positions, historical route data, online status, and route metrics reveal worker movements and customer visit patterns.
- **User-generated evidence** — deviation photos, inspection photos, sign-off artifacts, and audio submitted for transcription may contain sensitive customer-site information.
- **Push notification tokens** — Expo push tokens can be abused for unwanted notification delivery or used to disrupt/track users if bound to the wrong account.
- **Third-party API secrets and quota** — OpenAI and Geoapify access are server-held resources whose unauthorized use can create cost, service degradation, or data-handling risk.
- **Local PostgreSQL data** — local tables such as push tokens, time entries, route feedback, inspection photos, driver locations, and location history are trusted server-side data stores and must not be writable/readable across users without authorization.

## Trust Boundaries

- **Mobile client to Express API** — the client is fully untrusted. All authentication, authorization, identity binding, and input validation must happen server-side.
- **Route-local auth boundary** — the current Express layout mounts `mobileRoutes`, `plannerRoutes`, and `aiRoutes` without a shared authentication middleware, so each locally implemented handler must be reviewed as if it were directly internet-reachable unless it explicitly enforces auth itself.
- **Express API to upstream Plannix APIs** — the proxy forwards user bearer tokens to upstream services. Local endpoints that do not delegate upstream must still enforce the same identity and authorization guarantees.
- **Express API to local PostgreSQL** — local tables are directly writable/readable by the Node server. Any missing auth on these routes becomes direct data tampering or disclosure.
- **Express API to third-party APIs** — AI and routing endpoints spend server-held API keys. Public reachability without auth/rate controls can turn the server into an abuse proxy.
- **Websocket boundary** — realtime events cross from server to clients via Socket.IO rooms keyed by resource, tenant, and team identifiers. Room membership must be bound to authenticated identity, not client-asserted IDs.
- **Planner browser boundary** — the `/planner/map` surface is a browser-executed planner interface that renders live data from local APIs. Any mobile-controlled value that reaches this page must be treated as untrusted DOM input, especially because the planner flow currently exposes a script-readable credential to page JavaScript.
- **Public vs authenticated surfaces** — health/version/app bundle endpoints may be public, but user-specific mobile data, telemetry, notifications, and actions must require authenticated sessions and per-user scoping.
- **Internal/dev vs production boundary** — mock mode and `__DEV__` helpers are not production findings unless they are reachable in production. Dist artifacts, Expo dev helpers, and test-only hooks are lower priority unless they influence live server behavior.

## Scan Anchors

- **Production entry points:** `server/app.ts`, `server/routes/mobile/**`, `server/routes/ai.ts`, `server/routes/planner.ts`, websocket handlers in `server/app.ts`.
- **Highest-risk code areas:** local DB-backed routes in `server/routes/mobile/misc.ts`, `server/routes/mobile/routing.ts`, notification/websocket token issuance in `server/routes/mobile/notifications.ts`, realtime join logic in `server/app.ts`, AI proxy routes in `server/routes/ai.ts`, planner telemetry routes in `server/routes/planner.ts`, the planner browser template in `server/templates/planner-map.html`, and client auth storage in `client/context/AuthContext.tsx`.
- **Public surfaces:** `/api/version`, health/status, bundle/manifest/assets, and any route lacking explicit auth checks.
- **Authenticated surfaces:** most `/api/v1/mobile/**` proxy routes are intended to be authenticated, but local handlers must be verified individually.
- **Dev-only areas to usually ignore:** `dist*`, `.expo`, tests, attached assets, and `__DEV__` web-only branding hooks unless production reachability is shown.

## Threat Categories

### Spoofing

This application relies on bearer tokens from the mobile client, but several local Express features derive identity from request bodies, hard-coded fallback IDs, or client-supplied websocket room identifiers instead of a verified server-side principal. The system must bind every protected HTTP and websocket action to the authenticated worker identity and must not trust `resourceId`, `teamId`, `tenantId`, or `driverId` values supplied by the client.

### Tampering

Field workers can update statuses, upload evidence, submit telemetry, and write route feedback or push-token registrations. These writes matter operationally and can affect dispatching, notifications, and audit trails. All state-changing endpoints must validate input shape and must scope writes to the authenticated worker so one user cannot alter another worker’s status, device bindings, GPS records, or local server-side records.

### Information Disclosure

The app handles customer names, addresses, order notes, team state, notifications, signatures, photos, and precise GPS data. Realtime channels and local database read endpoints are especially sensitive because they can aggregate cross-user operational data quickly. The system must ensure that order data, telemetry, and notifications are only disclosed to the intended authenticated worker/team and that errors/logs never expose secrets or internal details.

### Denial of Service

Several endpoints proxy to paid or resource-intensive third-party services (AI inference, transcription, image analysis, route planning) and some routes write directly to local storage or databases. Without authentication, rate limits, and request-size enforcement, an attacker could burn API quota, exhaust DB/storage capacity, or keep realtime infrastructure busy. The system must apply authentication, input bounds, and abuse controls to cost-bearing and storage-heavy endpoints.

### Elevation of Privilege

The main privilege-separation risks are broken access control and identity confusion inside the Express layer: a caller could attempt to subscribe to another driver’s websocket rooms, register another driver’s push token, read local time/location records, or trigger server-side actions using arbitrary IDs. The system must enforce per-user authorization on all local routes and must ensure that upstream-authenticated behavior is preserved for any feature implemented locally instead of proxied upstream.
