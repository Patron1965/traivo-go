---
name: Article field-report endpoint
description: Why Traivo Go writes article §4 field-reports to an invented mobile endpoint, and the constraint future work must respect.
---

# Article §4 field-report writeback

**Decision:** §4 article field-reporting (reportingType antal|status|foto|fotogalleri|text, value → the article's `reportingMetadataField` metadata key) is persisted via an invented `POST /api/mobile/orders/:id/article-report`. Mock writes `order.metadata[reportingMetadataField]` for real round-trip; live best-effort proxies the same path.

**Why:** the provided Swedish spec (§4 + §8) defines the *fields* and says the value is written to a metadata key by NAME (exact match, `antal` ≠ `antal_matavfall`), but names **no** write endpoint. The real metadata-write route lives only in Traivo One's `docs/traivo-go-api-match-report.md` / `MOBILE_API.md`, which are explicitly *not* in this repo (spec line: "be backend-teamet om dem vid behov"). A code-review once asserted a `POST /api/mobile/tasks/:id/metadata-update` exists — that was unverifiable against our assets, so it was not adopted. Inventing one honest, documented mobile-namespaced path beats swapping in another unverifiable one.

**How to apply:** if the real Traivo One article/metadata-write endpoint is ever confirmed, repoint the live branch of this route (and the §8 read-only `metod`/metadata-system caveat) to it. Photos are sent as compressed (quality 0.7) base64 data URIs — the app's convention (InspectionScreen/ReportDeviationScreen) — never device-local `file://` URIs.
