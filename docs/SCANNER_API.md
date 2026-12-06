# Scanner API contract

All responses are `Cache-Control: no-store`. Suspect text/URLs and AI explanations must be rendered as inert text, never HTML, embedded pages or automatic navigation. Only curated guidance-resource IDs may resolve to reporting links.

## Disclosure and opt-in

`GET /api/scan` returns a versioned `disclosure` object without provider calls. Clients must display the relevant text before opt-in and faithfully display Google threat notices/freshness metadata afterward. Current version: `2026-12-06`.

The Phase 4 same-repository frontend imports that exact shared `PRIVACY_DISCLOSURE` object instead of making a redundant preflight request. It renders both disclosures before unchecked provider controls and uses the same disclosure version in JSON/multipart consent. Other API clients can retrieve it through GET. Content edits revoke sensitive-content review; reset clears consent.

External checks default off, even with configured keys. Request consent separately for Gemini and Safe Browsing. Gemini also requires `reviewedNonSensitive: true`: the user confirms they reviewed the input/screenshot and removed sensitive or personal information. This declaration is not automatic sensitive-data detection. Do not send unreviewed screenshots externally.

## JSON

`POST /api/scan`, `Content-Type: application/json`, total <=64 KiB:

```json
{
  "input": {
    "mode": "text",
    "content": "Send your OTP immediately.",
    "exposure": "received"
  },
  "consent": {
    "gemini": false,
    "safeBrowsing": false
  }
}
```

| Mode | Required fields | Optional fields |
| --- | --- | --- |
| text | `content`: nonblank, <=8000 characters; includes transcripts/offers | `exposure` |
| url | `url`: absolute HTTP/HTTPS, <=2048 characters | `exposure` |
| email | `content`: nonblank, <=8000 characters | supplied `sender` <=320, `exposure` |

Exposure is `received` (default), `clicked`, `disclosed` or `paid`. Sender text is not authenticated identity. Strict schemas reject extra fields and invalid modes. Screenshots cannot be represented as JSON byte arrays/base64.

After displaying the disclosure, an explicit external opt-in looks like:

```json
{
  "gemini": true,
  "safeBrowsing": true,
  "reviewedNonSensitive": true,
  "disclosureVersion": "2026-12-06"
}
```

This is the `consent` value, not an independent request. Do not preselect or submit external consent silently.

## Multipart screenshots

`POST /api/scan`, `Content-Type: multipart/form-data; boundary=...`. Let the client library supply the boundary.

| Field | Contract |
| --- | --- |
| image | Exactly one PNG/JPEG/WebP file, <=3 MiB |
| context | Optional text, <=8000 characters |
| exposure | Optional stage string |
| consent | Optional JSON string following the consent contract above, <=500 characters |

Unknown/duplicate fields are rejected. Total multipart request <=3 MiB +64 KiB, including all metadata/overhead. Actual streaming bytes are counted even if Content-Length is absent or inaccurate. Body reading has a 5-second deadline. Compressed incoming bodies are unsupported.

Image type must match magic bytes and decoder format. A full pixel decode is required; truncated/malformed images, animated/multi-page files and images outside 4096×4096 /12-million-pixel bounds are rejected. Valid images are orientation-corrected, resized inside 2048×2048 and re-encoded as metadata-free WebP in memory. No uploads are written to disk. This can reduce legibility; it does not redact visible personal details or prove image authenticity.

## Successful response

`200` contains:

- `assessment`: normalized original fields, local/AI/reputation evidence, nullable risk/severity, provider checks, curated guidance, limitations and processing trace.
- `imageAnalysis`: `not_requested`, `unavailable`, `interpreted` or `uncertain`; optional transcription is always `ai_inference`. No image source offsets are fabricated.
- `imageUrls`: candidate strings labelled `unverified_image_transcription`; never promoted to independently supplied text.
- `reputation`: URL, origin, `threat_match` / `no_known_match` / `provider_unavailable` / `not_assessed`, known threat types, `checkedAt` and `validUntil` epoch milliseconds.
- `notices`: privacy/rendering limitations and separately Google-attributed threat warnings. Local/AI findings do not inherit Google attribution.

Text quotations must match original source offsets. An incorrect model offset can be independently re-anchored only when its exact quotation occurs once in the original field and also matches the masked provider payload; ambiguous or unsupported quotations are rejected. The existing scorer, not Gemini, produces the final index. Lack of evidence yields null rather than a fabricated reassuring zero. No-match is not safety. A verified threat for an image-derived URL verifies that URL's reputation, not the accuracy of its extraction from the screenshot.

Display Google warnings only while the associated reputation result remains fresh (`validUntil` and no older than 30 minutes); recheck or remove them after expiry. Render every provided warning/attribution/learn-more field when applicable. Do not present a locally detected signal as a Google finding. Learn-more links are fixed curated destinations.

## Errors and failures

| HTTP | Meaning |
| --- | --- |
| 400 | Malformed JSON/multipart, strict schema/consent failure, malformed URL/image, unsupported dimensions |
| 403 | Cross-origin request rejected |
| 408 | Incoming body deadline exceeded |
| 413 | Byte cap/image limit exceeded |
| 415 | Unsupported media/compression or screenshot JSON transport |
| 429 | Instance rate/concurrency gate; Retry-After 60 |
| 500 | Sanitized unexpected internal failure |

Provider outages, invalid output, safety blocks, timeouts and missing keys normally return `200` with explicit per-provider/per-URL states and local results. Screenshots without working image interpretation never invent image text/findings; optional context remains text-only evidence. No raw upstream error or key is returned.

`GET /api/health` distinguishes configured/unconfigured from `live_verified`/`not_verified`. It makes no paid calls; live proof exists only after a validated real response in that server instance and expires after five minutes. It is neither a distributed health registry nor a provider uptime guarantee.

## Assessment outcome and provider-status correction

`assessment.risk.status` can be `no_indicators`: `severity=low`, `score=null`, empty `evidenceIds`. The UI labels this low detected risk with no numerical index, never guaranteed safety. This state requires completed Gemini plus `assessment.contextReview.status=assessable`, a supported original content-field quotation and `ai_inference` provenance, no risk findings, and no discarded findings. The schema validates those relationships. Ordinary numeric `assessed` results and genuine nullable `insufficient_evidence` results remain. An empty evidence list or completed provider call alone cannot trigger `no_indicators`.

Provider `availability` now also distinguishes `not_checked` (not requested/no eligible input; configuration was not checked) and `disabled` (key present but runtime disabled), alongside `not_configured` (missing credentials), `available` and `unavailable`. Check `status` remains separate; no unrequested/disabled check is reported completed. `GET /api/health` already exposes configured/enabled/connectivity separately without keys. No consent/disclosure version or runtime enable flag changed.

## Conversation progression (Phase 7.3)

`assessment.progressionTimeline` is derived without external calls for existing `mode: "text"` submissions:

- `status`: `available`, `insufficient_structure`, `insufficient_evidence` or `not_applicable`.
- `turns`: original order, stable `id`, 1-based `order`, literal `speaker`, nullable literal `timestamp`, original UTF-16 `start`/`end`, evidence-linked `observations` and Scam DNA `tactics`. Each observation has a stage, existing evidence IDs, exact quotation and explanation.
- `checkpoints`: stable `id`, `turnId`, existing `evidenceIds`, exact `quotation`, `explanation`, defensive `recommendation`, and qualitative `strength` (`pause` or `strong`).
- `earliestDangerCheckpointId`: first supported strong checkpoint, or `null`.

The assessment refinement validates all references and content by rebuilding the local projection from returned input/evidence/Scam DNA. Evidence must lie wholly within one turn; null spans, other source fields and cross-turn quotations are excluded. Labels/timestamps are supplied claims, not authenticated identity/time. Strong denotes a reason to stop and verify, not proven fraud or a probability. Risk scoring remains unchanged. The field is optional for existing assessment producers; `runScan` supplies it on every response. Other modes never receive fabricated turns. No extra consent or provider call is introduced.

## Other application routes

`POST /api/analyze` is a retained **local-only generic demonstration**, not the scam scanner or a consent bypass to Google. JSON fields are `inputText` (nonblank, <=8000 characters), optional `context` (<=2000) and optional `mode` (`standard` or `demo`); total body <=32000 bytes. The public default handler forces demo behavior regardless of a configured key. Successful output follows `lib/analysis-schema.ts`, with result and processing metadata; it is not the scam risk contract. Unexpected analyzer/output-validation failures now return 500 JSON `{"error":"Local analysis could not be completed. Try again."}` with no-store, without internal details. Request guard failures retain their existing JSON status.

`GET /api/health` reports configuration/readiness without contacting Google. Scanner-specific body/origin/capacity controls apply to `/api/scan`; do not assume every legacy route has identical rate limiting or paid behavior. No new route was added in refinement. See [architecture](ARCHITECTURE.md) and [Google services](GOOGLE_SERVICES.md).
