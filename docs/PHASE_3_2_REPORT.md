# Phase 3.2 — Google provider remediation

6 December 2026, Asia/Kolkata. Target repository/remote and `main` branch were verified before editing; all existing Phase 2/3 changes were preserved. No commit, push, deployment or Phase 4 work occurred.

## 1. Confirmed root causes

- **Safe Browsing:** the adapter required JSON, while the live v5 endpoint returns `application/x-protobuf`. Valid binary results were rejected. Schema-based decoding now accepts the real responses.
- **Gemini diagnostics:** authenticated metadata does not establish generation suitability. The configured 3.8 model's minimal text took 33.714 seconds in this run, outside the unchanged 12-second application budget. The earlier investigation's HTTP 504 is now classified explicitly, but its underlying cause is not conclusively established.
- **Actual-adapter compatibility:** Flash-Lite passed direct generation but initially rejected the application's nested constrained schema. A structural transport schema fixes that mismatch; full local Zod bounds remain mandatory. Bad model offset counts initially rejected entire output bundles; findings are now individually verified and exact, unique quotations can be independently re-anchored. Unsupported/ambiguous quotations still fail grounding.

## 2. Skills and official references used

- Gemini skill: `C:/Users/akava/.codex/skills/gemini-api-dev/SKILL.md`; model/API claims checked against official docs and actual account discovery rather than trusting the skill's model list.
- Review/security instructions: `C:/Users/akava/.codex/skills/code-review/SKILL.md` and `references/auth-recovery.md`; trusted CLI discovery, sanitized evidence handling, no automatic login or fabricated review. PATH discovery returned no CodeRabbit executable; no external review ran.
- Testing resource: `C:/Users/akava/OneDrive/Desktop/PROMPT_X_AIMERS/.agents/skills/webapp-testing/SKILL.md`; bounded response/state assertions, preserving the existing TypeScript Playwright stack.
- Root `AGENTS.md` and existing Phase 3 source/tests/API/report were read. Gemini documentation MCP supplied the official JavaScript `list_models.ts` example; official model pages confirm text/image/structured-output support.
- Protocol sources: [Safe Browsing overview](https://developers.google.com/safe-browsing/reference), [hash search](https://developers.google.com/safe-browsing/reference/rest/v5/hashes/search), [RPC reference](https://developers.google.com/safe-browsing/reference/rpc/google.security.safebrowsing.v5), [official schema](https://github.com/googleapis/googleapis/blob/master/google/security/safebrowsing/v5/safebrowsing.proto), [Duration schema](https://github.com/protocolbuffers/protobuf/blob/main/src/google/protobuf/duration.proto), [protobufjs](https://github.com/protobufjs/protobuf.js).
- Model references: [3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite), [3.1 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite), [thinking/migration guidance](https://aistudio.google.com/docs/whats-new-gemini-3.6). Google's [Web Risk repository](https://github.com/google/webrisk) documents the synthetic malware test string used only for hashing, never navigation.

## 3. Safe Browsing implementation changes

`lib/server/safe-browsing-protobuf.ts` uses a fixed wire-compatible projection of the official `SearchHashesResponse`, `FullHash`, nested detail/enums and `google.protobuf.Duration` schema. `protobufjs/light` decodes the messages; no service annotations, remote schema loading or large generated client are needed. The already-installed `protobufjs@7.6.6` is now an explicit pinned dependency; npm installed no additional runtime packages or framework upgrades.

The adapter accepts protobuf media types or JSON, measures the body before decoding (512000 bytes maximum), validates the decoded shape through existing Zod checks, and retains the same domain provider contract. Endpoint, header authentication, consent, canonicalization, hash-only transmission, sensitive-destination filtering, exact-match logic and Google notices remain intact.

## 4. Protobuf validation and caching behavior

Before library decoding, bounded wire validation checks tags, nested frame lengths, varint widths, known field types, collection counts, signed-int32 enum ranges and exact 32-byte hash fields. Duration seconds/nanos must fit their documented range and be nonnegative for caching. Overflow cannot wrap an unknown enum into a known threat or invalid nanos into zero. Fractional durations are preserved, then rounded down to milliseconds to avoid extra freshness.

Supported wire types are varint (0), fixed64 (1), length-delimited (2) and fixed32 (5). Unknown fields of these types are skipped; known nested messages are bounded. This proto3 projection intentionally rejects legacy groups (3/4), malformed/duplicate singular fields and resource-limit violations rather than assuming a clean result. It does not implement unrelated RPCs/hash-list schemas. Future unknown enum values invalidate only their enclosing threat detail; other valid details can still contribute. CANARY/FRAME_ONLY remain non-enforceable for top-level warnings.

Every queried prefix receives its response-specific expiration, including negative results. Positive/negative cache rules remain capped at 30 minutes, with freshness rechecked before warnings. Failures are not cached as no-match. Full 32-byte equality remains mandatory; prefix collisions never produce a threat verdict. Tests use independently parsed official-field-number fixtures and a hand-authored negative-result wire fixture.

## 5. Gemini diagnostic results

Separate direct diagnostic deadline: **45 seconds**; production deadline remains **12 seconds**. Only sanitized model/stage/status/timing/categories were recorded. No raw errors, keys, prompts or image contents were logged.

| Model / stage | HTTP | Measured time | Outcome |
| --- | --- | ---: | --- |
| Configured 3.8 metadata | 200 | 0.761 s | Advertises generateContent |
| Model discovery | 200 | 0.307 s | Eligible Flash models found; no further page |
| 3.8 minimal text | 200 | 33.714 s | Expected synthetic text returned |
| 3.8 structured JSON check | 200 | 16.411 s | Expected structured value not verified under this diagnostic's token budget; not evidence of unsupported capability |
| 3.8 synthetic image | No response by deadline | 45.013 s | Diagnostic deadline exceeded |
| 3.5 Flash-Lite minimal text | 200 | 1.614 s | Passed |
| 3.5 Flash-Lite structured JSON | 200 | 0.955 s | Passed |
| 3.5 Flash-Lite synthetic image | 200 | 1.062 s | Passed |

3.5 and 3.1 Flash-Lite were the two documented, discovered alternatives considered. Testing stopped after 3.5 passed; no generation request to 3.1 was needed. These are single controlled observations, not latency or accuracy benchmarks. Intermediate actual-adapter checks exposed schema and grounding issues described above; their failures were not treated as successful integration.

## 6. Model selection recommendation

Select **`gemini-3.5-flash-lite`**: documented multimodal/structured support plus successful direct and actual-adapter checks, within the existing budget in these observations. The application default, `.env.example` and only the `GEMINI_MODEL` line in ignored `.env.local` were updated. All other environment text, including both keys, was preserved. Configurability remains.

Flash-Lite uses its documented default minimal thinking; other configured models retain the existing low-thinking setting. Production request deadlines, token/response caps, local validation, scoring and privacy protections were not relaxed. Metadata alone did not trigger the switch.

## 7. Actual live adapter results

The final configured-model opt-in suite passes **4 tests**:

1. Gemini text through the real SDK/application adapter, with structured output and source-grounded inference evidence.
2. A generated benign screenshot through image sanitization, the real Gemini adapter, response validation and the existing scorer. Transcription stays unverified AI inference, image offsets stay null, and the AI-only score stays capped.
3. Safe Browsing adapter returns no-known-match for `example.com`; this is not a safety claim.
4. Google's official synthetic malware string produces an exact live threat match and passes through the scanner handler with reputation evidence, high heuristic index and Google attribution. Neither test target was opened, fetched or executed.

An intermediate configured-model text rerun rejected all evidence due to model counting errors; independent exact/unique re-anchoring corrected that reliability issue without accepting unsupported quotes. The latest configured-model run passed all four cases. Direct API success and mocked success remain separate from this actual-adapter evidence.

## 8. Automated verification results

Final local suite: **13 files, 259 tests passed**, 0 failed/skipped. This retains prior meaningful coverage and adds protobuf/wire/range/cache tests, gateway status tests and grounding/transport regressions. Lint/typecheck, production build, Playwright and audit outcomes are recorded in the final verification note below. Gateway 502/503/504 tests assert sanitized messages and no upstream-content/key leakage; existing deterministic/partial-failure tests remain.

Earlier failures were resolved or documented: malformed test-table fixtures were corrected; a browser assertion raced cold API compilation and now waits for/asserts the actual response; Windows/OneDrive generated-cache `EPERM` prevented repeated build cleanup. Automatic review blocked a manual cache-deletion command, so no manual deletion occurred. The old generated cache was safely preserved under ignored `node_modules/.cache/phase32-next-cache`, and a fresh normal `npm run build` succeeded without changing production build configuration. No source files were removed for that workaround.

## 9. Modified files

New: `lib/server/safe-browsing-protobuf.ts`, `tests/safe-browsing-protobuf.test.ts`, `scripts/gemini-diagnostics.mjs`, this report.

Updated: `lib/server/safe-browsing-provider.ts`, `provider-utils.ts`, `gemini-provider.ts`, `lib/scam/evidence.ts`, `lib/gemini.ts`, `.env.example`, `package.json`, `package-lock.json`, `tests/gemini-scam-provider.test.ts`, `live/provider-smoke.test.ts`, `scripts/live-smoke.mjs` (forwards test filters), `e2e/home.spec.ts` (waits for HTTP response), README and relevant architecture/API/security/testing/judge/Gemini/Phase 3 documentation. Existing `.env.local` changed only its non-secret model setting and remains ignored/untracked. The shared working tree still contains earlier phases' uncommitted changes.

## 10. Security and privacy verification

No raw URL fallback, third-party AI provider, website visit, frontend redesign, database or Firebase was added. Provider endpoints remain fixed. Body limits, exact hashes, consent, reviewed non-sensitive input, redaction/metadata removal, provenance, local scoring, curated recovery resources, rate controls and Google attribution remain enforced. Unsupported quotations never become evidence; quote re-anchoring requires exact/unique original and masked-source matches.

Safe Browsing remains **disabled by default** despite live verification. Public enablement still requires a client that visibly presents the advance notice and timely Google-attributed warnings; implementing that client is Phase 4 work and was not begun. Opt-in developer tests enable only their provider object. This satisfies the instruction to enable only after both technical and usage requirements are met, rather than equating a passing adapter test with complete deployment compliance.

## 11. Remaining blockers

No unresolved implementation blocker remains for these targeted fixes. The original 3.8 generation/gateway problem is not conclusively diagnosed; its image/structured checks are not claimed verified. Selected Flash-Lite and Safe Browsing are now verified by small synthetic integration tests, which do not establish all-input reliability, accuracy, quota, account-tier compliance or production uptime. Existing heuristic redaction/OCR/scoring limits and non-distributed instance limits remain. Compliant warning/disclosure UI and deployment hardening remain required before public reputation enablement. CodeRabbit was unavailable; no external review is claimed.

## 12. Phase 4 readiness verdict

**Ready for Phase 4 integration with both Google adapters live-verified on the documented synthetic cases.** Preserve provider consent, warning freshness, inert rendering and uncertainty labels in that UI. No commit, push, deployment, MedLens modification or Phase 4 implementation occurred.

### Final verification note

| Final check | Actual result |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | **13 files /259 passed /0 failed /0 skipped**; 49 added tests beyond Phase 3 |
| `npm run build` | Passed using the normal config after preserving the old generated cache |
| `npm run test:e2e` | **2 passed /0 failed /0 skipped**, 20.2 seconds overall |
| Opted-in `npm run test:live` | **4 passed /0 failed /0 skipped**, 4.54 seconds overall, configured default model with no override |
| `git diff --check` | Passed; only Git's LF/CRLF notices |
| `npm audit --json` | **0 vulnerabilities** |
| Client bundle / lock | **10 JavaScript files checked, 0 configured-secret matches**; manifest/lock metadata consistent |

`.env.local` and the preserved generated cache remain ignored. The final live rerun occurred after the integer-range guards and quote-anchoring fixes; it verifies the actual updated adapters, not an earlier revision. No additional diagnostic retries were needed after this pass.
