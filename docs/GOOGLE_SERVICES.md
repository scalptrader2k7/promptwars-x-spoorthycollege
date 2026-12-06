# Google Services integration

This is the current integration/configuration guide. [Gemini compatibility history](GEMINI_COMPATIBILITY.md) and phase reports preserve earlier decisions and live outcomes; they do not override current source or establish present availability.

## Gemini contextual and visual analysis

`lib/server/gemini-provider.ts` uses `@google/genai` 3.7.0, the existing `models.generateContent` surface and the fixed `generativelanguage.googleapis.com` endpoint. The default is `gemini-3.5-flash-lite`, overridable by server-only `GEMINI_MODEL`. This refinement does not migrate APIs or change models.

The caller must opt in with the current disclosure version and `reviewedNonSensitive=true`. Text fields receive same-length heuristic masking; screenshots are decoded/re-encoded without metadata but **pixels are not redacted**. Input content remains untrusted data in the prompt. No tools, browsing, remote agents or arbitrary actions are enabled.

The adapter requests structured JSON, then applies strict Zod validation, source grounding and provenance checks. Text quotations must match original and masked fields; only exact unique quotes can repair offsets. Rejected findings invalidate reassuring contextual coverage. Image-only observations have no invented text offsets and remain `ai_inference`. The model supplies findings, not final risk weights or reporting links.

Limits: 12-second deadline, 4096 output tokens, one SDK attempt. HTTP 429, 503, denied credentials, timeout, blocked/invalid output and unsupported models yield sanitized unavailable states; local rules/guidance remain available. No retries occur in the interactive adapter. The saved benchmark was produced by an earlier CLI that could retry selected failures; the corrected current CLI follows its no-retry policy and documents the historical deviation in [benchmark methodology](BENCHMARK.md).

Configuration: optional `GEMINI_API_KEY` and `GEMINI_MODEL` in ignored local env or hosting server secrets. No `NEXT_PUBLIC_` prefix. See [official API-key setup](https://aistudio.google.com/api-keys) and [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits). Quotas, access and retention/data-use terms depend on the account; the app does not promise third-party non-retention.

## Safe Browsing v5 reputation

`lib/server/safe-browsing-provider.ts` uses a fixed Google hash-search endpoint, sends four-byte hash prefixes and verifies exact full hashes locally. It does not send the original URL or fetch its destination. Network/account metadata and partial URL-derived information still reach Google; hashing is not complete anonymity.

The service needs `SAFE_BROWSING_API_KEY`, operator enablement `SAFE_BROWSING_ENABLED=true`, and independent per-scan consent. Default is disabled. Sensitive/private destinations are skipped. Known text URLs are checked concurrently with Gemini; newly transcribed image URLs may require a dependent batch within the five-URL scan budget. Cache entries contain hash-derived results, expire with Google duration capped at 30 minutes, and are rechecked before display. Prefix collisions alone never establish a threat.

Fresh exact threat matches receive qualified warnings, attribution **“Advisory provided by Google”** and fixed learn-more links. A no-known-match result is not safety; an image-derived match cannot validate transcription accuracy. Disabled, absent, unavailable and unrequested states remain distinct. Five-second lookup deadlines and no automatic adapter retries preserve fallback behavior.

Safe Browsing's commercial use requires a separate agreement. Operators must review [Google terms](https://developers.google.com/safe-browsing/terms), [service overview](https://developers.google.com/safe-browsing/reference) and warning requirements before enabling it; the college MVP does not claim Google endorsement.

## Evidence and live verification

Phase 9's bounded smoke: one clean Safe Browsing lookup passed; one Gemini text request returned HTTP 503; two expensive/image/threat cases were filtered out. The later stored benchmark includes 95 completed Gemini cases, separate from that smoke. Neither proves current uptime. Phase 10.1 made **no live provider requests** and did not rerun the benchmark.

Default unit/browser tests use local rules or explicitly labelled mocks. `RUN_LIVE_SMOKE` and `RUN_LIVE_E2E` enable separate, synthetic-only suites when deliberately requested. See [testing](TESTING.md). `/api/health` only reports configuration and short-lived instance-local verification state; it never probes Google and cannot certify access across cold starts.

## Production controls

The process-local scanner limiter is not a project/global quota. Before public paid use, verify deployment access/edge controls, Google project request/token quotas, available spend caps, alerts and a shutdown procedure. Keep secrets unset for an unrestricted zero-key demo if those controls cannot be assured. [Deployment guide](DEPLOYMENT.md) records the required gates. No Firebase, n8n or other Google integration is implemented.

## Fresh Phase 10.2 smoke

All four existing adapter cases passed with the existing configured model/keys: grounded synthetic text, synthetic image interpretation/scoring, example.com no-known-match and the official synthetic malware hash match through adapter/scanner with attribution. Cases run sequentially with at least 6667 ms spacing; an unavailable service skips its subsequent case rather than repeating quota/outage traffic. No test destination was visited, no full benchmark ran, and no key/model was changed. This is bounded current integration evidence, not an uptime or real-world accuracy guarantee. Full results: [Phase 10.2 report](PHASE_10_2_FINAL_VERIFICATION_REPORT.md).
