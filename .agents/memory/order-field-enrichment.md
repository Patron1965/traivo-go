---
name: Order field enrichment paths
description: Where new Order fields must be wired server-side so they reach both the list and detail screens
---

# Order field enrichment (server)

New fields on the Order model must be plumbed through THREE places or they silently
disappear in one surface:

1. `enrichOrderForMobile` (server/routes/mobile/mockData.ts) — used by `/my-orders`
   list and single `/orders/:id`. Spreads the raw mock order, so static fields put
   directly on a MOCK_ORDERS entry flow through automatically.
2. `getMockV2Extras` (server/routes/mobile/orders.ts) — only adds v2-specific extras
   (frozen, bomChecklist, dependencyStatus, canStart, blockedBy, isPreTask, etc.) on
   `GET /v2/orders/:id` in MOCK mode.
3. `transformPlannixOrder` (server/routes/mobile/proxyHelper.ts) — LIVE mode mapping
   from upstream Plannix payload. Must explicitly map each new field (supports both
   camelCase and snake_case upstream keys); fields not listed here never reach a live
   client even if mock works.

**Why:** OrdersScreen reads the `/my-orders` list, OrderDetailScreen reads `/v2/orders/:id`.
A field added only to v2 extras shows in detail but the list badge never appears; a field
added only to mock data works in dev but is dropped in production (live proxy).

**How to apply:** When adding any order field that needs to appear in BOTH the orders
list and the detail view, update the mock order data (for list+detail) AND
transformPlannixOrder (for live). v2-only enrichments go in getMockV2Extras.
