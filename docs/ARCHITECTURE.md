# Architecture

Next.js 16.5 / React 19 / strict TypeScript / Zod remain the foundation. Existing pure Phase 2 modules are preserved and composed by the server scanner; the same scorer and curated guidance registry determine the final result.

```text
JSON or multipart POST /api/scan
 -> instance capacity gate -> same-origin/media checks
 -> streaming byte cap + body deadline -> strict request/consent schema
 -> screenshot only: signature + dimensions + full decode + metadata-free re-encode
 -> pure Phase 2 normalization/rules
 -> concurrently: consented Gemini context/image + known-URL hash reputation
 -> ground AI quotes; label visual transcription as unverified
 -> optional dependent hash lookup for newly transcribed URLs (within 5-URL budget)
 -> recheck reputation freshness -> deduplicate -> existing scorer + guidance
 -> strict response validation -> no-store JSON with inert rendering contract
```

The browser is the functional scanner. `/api/analyze` remains deliberately local-only with its generic legacy shape; `/api/scan` is the externally connected scam pipeline. The Phase 8 premium interface is implemented.

## Modules

| Boundary | Files / behavior |
| --- | --- |
| Pure domain | `lib/scam/contracts.ts`, `input.ts`, `urls.ts`, `text.ts`, `evidence.ts`, `scoring.ts`, `guidance.ts`, `engine.ts` |
| Provider ports | `lib/scam/providers.ts`; optional contextual/image and reputation metadata extend Phase 2 interfaces |
| Scanner contracts | `lib/scam/scan-contracts.ts`; strict envelope, consent version, image uncertainty, per-URL status/freshness, notices |
| Streaming guard | `lib/bounded-body.ts`; shared by existing JSON guard and scanner; measures actual chunks before accumulation exceeds cap |
| Upload boundary | `lib/server/scan-request.ts`, `images.ts`; strict multipart fields, actual MIME/signature/decoder checks, no disk writes |
| Gemini | `lib/server/gemini-provider.ts`, `privacy.ts`; fixed Google endpoint, structured schema, low thinking, bounded output/time, same-length masks, exact source checks |
| Reputation | `lib/server/safe-browsing-url.ts`, `safe-browsing-provider.ts`; byte canonicalization, PSL suffixes, SHA256 prefixes, exact-hash verification, bounded memory cache |
| Protobuf | `lib/server/safe-browsing-protobuf.ts`; fixed Google schema projection, bounded wire validation and protobufjs decoding; JSON remains supported |
| Orchestration | `lib/server/scan.ts`; concurrent independent calls, dependent image URLs, validation, provenance, correlation-preserving scoring |
| Health/abuse | `lib/server/readiness.ts`, `scan-limiter.ts`; no paid health probes, recent instance-local live proof only, bounded instance throughput/concurrency |
| Routes | `app/api/scan/route.ts`, preserved health and local-only legacy route |

## Data contracts and evidence

The Phase 2 normalized input preserves original UTF-16 source fields and extracted URLs. An optional `unverifiedImageUrls` list is distinct from independently supplied text URLs; deterministic text/URL rules are never run over AI transcription as if it were original user text. Screenshot bytes are never returned in assessments.

Provider output is untrusted. Text findings must match both original and redacted source at validated offsets. Model counting mistakes can be re-anchored only to an exact, unique original quotation that also matches the masked payload; ambiguous/unsupported findings are rejected. Image findings have null source spans and retain `ai_inference`; transcription/interpretation status and uncertainty are separate response fields. A model cannot submit a final score, reputation verdict, arbitrary action or reporting destination.

Reputation evidence is built from validated fresh results bound to requested URLs, not from provider-generated evidence arrays. Per-URL results preserve submitted-text versus unverified-image origin. Unknown Google threat details or attributes are ignored; CANARY/FRAME_ONLY records do not support top-level warnings. Four-byte collisions never establish a threat: an exact full SHA256 match is required.

`assessmentSchema` checks source/ID consistency and reputation subject binding. `scanResponseSchema` is parsed both by composition and at the HTTP boundary. Original deterministic findings and AI inferences remain separate provenance; existing group-max scoring prevents their overlapping indicators from inflating risk.

## Budgets and deployment

JSON: 64 KiB total. Multipart: 3 MiB + 64 KiB total; image itself <=3 MiB. Stream deadline: 5 seconds. Static images: <=4096 on either side, <=12 million pixels. Native processing has a 3-second processing timeout (queue time is not included); max four concurrent scans per instance bounds outstanding work. Sanitized images fit within 2048×2048 and 3 MiB.

Gemini: one request, 12-second deadline, 4096 output-token cap, one SDK attempt, no tools. Safe Browsing: at most five unique URLs and 150 unique prefixes per scan; usually one batch, up to two when image extraction is dependent. Each lookup has a 5-second deadline; no automatic retries. Route `maxDuration` is 30 seconds. Budgets are controls, not measured latency guarantees.

Safe Browsing cache holds only derived prefixes and Google full-hash threat records, never submitted URLs/content. Positive and negative results honor the service duration capped at 30 minutes, are revalidated before response/warnings, and are not persisted. Cache eviction is bounded by 5000 prefixes and 10000 full-hash entries. Local caches and limits do not coordinate across serverless instances. Vercel remains the target; no deployment was performed.

## Browser composition

`app/page.tsx` retains its shell entry point. `components/workspace-shell.tsx` owns draft, consent, request identity and result state. Small scanner components under `components/scanner/` own inputs/local blob preview, privacy controls, examples, exposure/guidance, evidence highlighting and results/provider reputation. Pure `lib/scanner-client.ts` owns complementary validation, JSON/multipart serialization, bounded streaming response parsing and the shared response schema. Client imports never include `lib/server/` or credentials. Shared guidance is invoked directly for stage changes; detection/scoring stays on the server.

The approved midnight-purple, violet and magenta tokens, self-hosted Geist, shared AppShell and responsive scanner/results layout are implemented. Native controls, focus/live states, reduced motion and labelled scrolling preserve task usability. See DESIGN.md and the historical Phase 8 report; no visual redesign is part of refinement.

One active AbortController plus monotonic request IDs prevents duplicates and old completions from replacing a newer scan. Content/provider edits invalidate results and cancel pending requests. A 35-second browser deadline bounds fetch and response streaming (1 MiB cap); no automatic retries or substitute demo results. Cancelling the browser does not guarantee cancellation of work already started on the server or Google.

The exact shared `PRIVACY_DISCLOSURE` is rendered before unchecked provider options; it is also exposed through GET for other clients. Content edits revoke Gemini's sensitive-content review. Reset clears all consent and data. Blob URLs are revoked on replacement/removal/unmount. No browser storage is used. Current content stays in component memory until edit/clear/navigation.

`ScanResults` uses backend scores/severities, grounded source offsets, and labelled inference/transcription. Reputation expiry schedules a deadline capped at 30 minutes and refreshes when browser visibility changes; expired reputation hides the complete previous assessment (including its score and evidence) and requests reanalysis. Browser timers may be delayed while a tab is suspended. Fixed allowlisted educational links and registry-derived official reporting links are the only external anchors.

The real browser revealed Next's localhost normalization of a 127.0.0.1 request URL. The scanner now compares browser Origin to the actual HTTP Host authority when present, with protocol from Request.url, validated authority syntax and no forwarded-host trust. Requests without Host retain URL-origin checks. Cross-site fetch metadata and conflicting Origin are still rejected; regression tests preserve this boundary. TLS-terminating deployments must provide correct framework protocol/Host information.

## Phase 4.1 development and feedback correction

`next.config.ts` derives exact loopback/active IPv4 addresses using `localDevOrigins(networkInterfaces())` for Next development-resource origin checks. API origin/consent enforcement is separate and unchanged. The shell schedules focus after React commits loaded example input, completed results or errors. Assessment/error targets use `tabIndex=-1` without adding normal Tab stops. Layout, providers and detection/scoring remain unchanged. See `PHASE_4_1_REPORT.md`.

## Assessment UAT correction

Gemini structured output now separates contextual assessability from risk findings. The adapter grounds the review quote against both original and redacted content and invalidates it on dropped risk findings. `runScan` validates original-source/mode/provider relationships and passes this metadata to the pure scorer. Only the empty-evidence branch gains a non-numeric `no_indicators`/low outcome; existing scoring arithmetic is unchanged. Shared contracts and result rendering distinguish that state from insufficient context. Provider availability also distinguishes not checked, disabled and missing configuration. See `ASSESSMENT_UAT_REPORT.md`.

## Phase 7.3 conversation progression

After evidence grounding/deduplication and Scam DNA mapping, `runScan` derives `assessment.progressionTimeline` locally. `lib/scam/conversation.ts` recognizes bounded explicit speaker-labelled/WhatsApp transcripts with original UTF-16 offsets. `lib/scam/progression.ts` assigns surviving content findings wholly contained within a turn, carries per-turn Scam DNA tactics, and identifies the first strong defensive checkpoint in source order. Ordinary context receives no suspicious stage. No provider request or scoring change is introduced.

The shared assessment schema reconstructs and compares the canonical timeline, validating spans, supplied labels/timestamps, order, evidence/tactic/turn references, quotations, checkpoints and earliest selection at server and browser boundaries. The field is optional for existing assessment producers; `/api/scan` always supplies it. Results use existing visual tokens and inert text, an ordered vertical list and text-labelled checkpoints. Single-message/non-Message inputs are hidden; ambiguous or unsupported conversations show compact explanations. See `PHASE_7_3_PROGRESSION_TIMELINE_REPORT.md`.

## Phase 8 presentation architecture

`AppShell` supplies shared responsive navigation and a shield brand for scanner and benchmark. Self-hosted Geist and semantic CSS tokens define the approved midnight-purple palette; brand accents and risk colors remain separate. The scanner state machine and API serialization are preserved. A single Analyze button in the sticky editor header uses the native `form` association, with original validation, cancellation and request identities. Results prioritize score/uncertainty and registry-derived immediate guidance, then evidence, extracted `ScamDna`, timeline, checklist, recovery and technical checks. Secondary evidence uses native disclosures; required consent text remains visible.

The benchmark view continues to read the same sanitized frozen artifacts. The comparison table uses equivalent provider-completed cases across all modes; full-set accounting remains available with expanded matrices. Labelled keyboard-scrollable regions expose all columns on small screens. No data/scoring/provider/API changes or extra runtime endpoints were introduced. `PRODUCT.md`, `DESIGN.md` and `.impeccable/` record product truth, actual tokens and surface direction outside browser-delivered code. See `PHASE_8_UI_UX_REPORT.md`.

## Release deployment boundary

The tested runtime is Node.js 24.x, constrained in package.json and the lockfile. Next.js generates the scanner and benchmark pages at build time; all three API routes use the Node.js runtime. `/benchmark` reads validated `benchmark/results/public.json` during prerendering, so the artifact must be present before building. It cannot start a live benchmark. There is no writable runtime database or dependency on a developer machine path. The process-local limiter/cache/readiness state reset across instances and cold starts. See [Phase 9](PHASE_9_FINAL_RELEASE_REPORT.md) for production headers, quota/access controls, release evidence and exact deployment steps.

## Current engineering decisions

Keep domain rules/scoring/evidence pure and provider transports server-only; all eleven `lib/server/` modules use the boundary marker. The scanner's strict schemas intentionally validate at provider, composition, HTTP and browser boundaries: that repeated parsing protects different trust boundaries and is not removed as speculative optimization. The transcript contract recomputes canonical evidence relationships to reject tampering.

DNA, trust verification and progression reuse surviving evidence and do not call Gemini. Gemini and independent known-URL lookups run concurrently; image-derived URLs use a dependent lookup within the existing budget. Browser exposure/checklist changes do not trigger paid rescans. No database, authentication or new infrastructure is introduced.

The legacy `/api/analyze` contract remains a deliberately local generic demo. It now validates output and returns sanitized no-store JSON for an unexpected internal failure. Its legacy helper/schema/tests are retained because this route is an actual public entrypoint; they are not dead code. The unrelated unreferenced starter dialog was removed.

The scanner adapter currently imports its default model constant through the legacy Gemini helper. This is a small coupling concern; extracting it would alter a frozen detector hash, so no subjective refactor was made. The orchestrator and request-state component are moderately dense but have clear domain boundaries and focused regressions. A large rewrite is not justified for this release.

The benchmark is a separate CLI/build-time path: `lib/benchmark/` derives stored metrics, and `/benchmark` reads a validated artifact without provider calls. The CLI's esbuild and env-loader dependencies are explicitly declared at their already-locked versions. Current results and the later runner's retry deviation are documented in [benchmark methodology](BENCHMARK.md); detector hashes do not certify CLI policy adherence.

Current configuration: [Google services](GOOGLE_SERVICES.md), [API](SCANNER_API.md), [deployment](DEPLOYMENT.md). Historical architecture sections describe the evolution of existing behavior; historical test execution belongs to its phase report. [Phase 10.2](PHASE_10_2_FINAL_VERIFICATION_REPORT.md) records fresh verification of the refined source.
