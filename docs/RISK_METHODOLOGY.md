# Heuristic risk-indicator index v1

Implemented in `lib/scam/scoring.ts`; exercised in `tests/scam-scoring-guidance.test.ts`. These are application heuristics, not official evaluation weights, calibrated probabilities, or a detection accuracy benchmark.

| Indicator | Weight | Correlation group | Weak |
| --- | ---: | --- | --- |
| Artificial urgency | 10 | pressure | yes |
| Threat | 25 | pressure | no |
| Credential/OTP request | 45 | secrets | no |
| Suspicious payment | 30 | payment | no |
| Advance fee | 40 | payment | no |
| Unrealistic reward | 15 | offer | yes |
| Authority claim | 15 | identity | yes |
| Remote access | 45 | control | no |
| Avoid verification | 25 | secrecy | no |
| IP host | 10 | url_structure | yes |
| Misleading userinfo | 20 | url_structure | yes |
| Punycode | 10 | url_structure | yes |
| Shortener | 5 | url_structure | yes |
| Potential brand impersonation | 20 | identity | yes |
| Suspicious subdomain pattern | 10 | url_structure | yes |
| Other URL obfuscation/length | 5 | url_structure | yes |
| Reputation threat match | 90 | reputation | no |

1. Validate evidence. Sort deterministically by ID and serialized value, deduplicate repeated IDs and semantic `(provenance, indicator, subject)` signals. Text repeats count once per indicator. Source offsets remain in the retained evidence.
2. Ignore `unavailable` evidence for numeric scoring. Empty evidence alone still yields `score: null`, `status: insufficient_evidence`, `severity: insufficient_evidence`. A completed Gemini text/email review can instead produce `status: no_indicators`, `severity: low`, **still `score: null`**, only when its explicit assessability judgement has a quotation grounded in the original and masked content, there are no risk findings, and no findings were discarded. This means low detected risk in the reviewed content, not verified safety. No benign-looking input receives a fabricated zero.
3. AI inference contributes at most 15 per indicator. Its provenance is retained and cannot establish an independent strong signal. A reputation-threat indicator requires reputation provenance and a subject URL.
4. For each correlation group take only the largest weight across all subjects/providers, so repeated URLs or overlapping demands cannot inflate a group. Sum groups. This conservative aggregation can undercount separate threats.
5. Cap at 100 when there is an independent non-weak signal, 49 for independent weak signals only, or 29 for AI inference only. Missing provider results never subtract points.
6. Severity: 0–29 low; 30–59 moderate; 60–79 high; 80–100 critical. A low value means few heuristic signals, not verified safety. Zero is contractually representable but current positive-weight rules do not manufacture it for evidence-free scans.

Examples: urgency plus threat contributes 25, not 35. Suspicious payment plus advance fee contributes 40, not 70. Credential request plus authority claim contributes 60. A trusted reputation threat contributes 90. Arithmetic tests use injected synthetic reputation evidence; their passing is not a live reputation check. Separate live integration history is documented in the phase reports and Google services guide.

Trust preconditions: `scoreEvidence` accepts typed, validated evidence from trusted application adapters. It cannot authenticate a caller-supplied reputation assertion. Phase 3 must bind each reputation assertion to its provider response and queried URL and validate AI snippets against original input before scoring. Never expose raw evidence ingestion as a public API.

Phase 3 implementation: `lib/server/scan.ts` now performs this binding and source validation, constructs reputation evidence only from fresh checked subjects, and rechecks freshness after concurrent work. Provider-generated evidence arrays cannot directly establish reputation. Image-only findings remain AI inference with no fabricated source offsets; an image-derived URL's verified reputation does not verify its transcription. The numerical weights, thresholds and correlation policy above remain unchanged.

Limits: English lexical patterns, limited negation handling, local structural URL heuristics, a small brand allowlist, and uncalibrated weights. They can miss paraphrases, languages, cross-message dependencies and real impersonation, and can flag legitimate contextual requests. No sender authentication, live DNS, domain-age, redirect resolution, OCR or site inspection occurs. No known reputation match would mean only that the checked service found no listed threat at that time.

## UAT correction: assessment coverage is separate from risk evidence

The original evidence-only scorer conflated a completed analysis with no supported scam indicators and genuinely insufficient context. Gemini now reports an explicit contextual assessability judgement with a source quotation, separate from its risk findings. The adapter validates/grounds it and labels its provenance `ai_inference`; it is not independent authentication or a negative scoring weight. The final deterministic scorer only selects the new non-numeric no-indicator outcome when the validated preconditions hold. All existing positive weights, correlation groups, AI caps and severity thresholds remain unchanged. Existing risk evidence always takes precedence and cannot be cancelled by reassuring wording or a context review.

A successful provider call with no review, vague fragments, rejected findings, unavailable checks, local-only empty findings, URL-only no-match and unread/interpreted screenshot coverage do not independently justify this text/email no-indicator outcome. They retain the conservative nullable insufficient-evidence result when there are no positive findings. Source grounding verifies the quoted text exists, not the truth of the model interpretation. See `ASSESSMENT_UAT_REPORT.md` for actual verification and limits.

## Benchmark interpretation

The separate experiment uses threshold 15 as an alert convention; it does not change this scorer or the app severity cutoffs. Current synthetic outcomes, coverage, abstentions and the retry-policy deviation are documented in [benchmark methodology](BENCHMARK.md). Synthetic results do not calibrate the risk index or establish real-world accuracy.
