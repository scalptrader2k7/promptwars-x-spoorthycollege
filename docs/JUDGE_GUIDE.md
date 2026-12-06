# Judge guide

## First minute

**AI Scam Shield — Detect. Explain. Prevent. Prove.** Examine suspicious communications, see supported evidence and take an independent verification or recovery step. Four inputs share one scanner: Message, Website URL, Email and Screenshot.

Start with [README setup](../README.md#installation-and-quick-start): Node 24.x, `npm ci`, optional non-overwriting `.env.local` copy, `npm run dev`. No Google key is needed for a repeatable local demonstration. Open `http://localhost:3000`. The current local work must be included in the eventual submitted Git revision; it has not been pushed here.

Rules run on the app server. Gemini optionally supplies grounded contextual/image findings; Safe Browsing optionally checks URL hash reputation. Both need separate explicit consent. The application, not Gemini, computes a heuristic index. No website destination is opened, no account is authenticated, and no recovery action is submitted automatically.

## Recommended demonstration order

1. **Banking / KYC phishing:** load the synthetic example and Analyze with Google checks off. Inspect the index, exact highlights and provenance. Expand a Scam DNA tactic and its supporting evidence. The fingerprint bands encode categories, not confidence.
2. **Verify before acting:** tick one trust checklist item. Risk must remain unchanged; completion does not authenticate the sender. Change exposure to paid and inspect immediate recovery/official reporting resources without a new paid scan. Clear to reset inputs, consent and answers.
3. **Fake offer:** load **Employment advance fee**, or paste the conversation below. Inspect upfront-payment evidence and original-order progression. A high stipend alone does not prove fraud. Unsupported turns must not acquire fabricated stages.
4. **URL, email and screenshot:** show structural URL hints without fetching the site, an email body with unauthenticated sender text, and a synthetic image. Without Gemini, only optional screenshot context is analyzed; pixel interpretation is unavailable. Do not submit personal screenshots.
5. **Uncertainty:** use **Legitimate communication** or `hello`. Local empty evidence may remain unassessable; only a separately grounded Gemini context review can produce non-numeric `no_indicators`. Neither is a safety guarantee. Show visible unavailable/disabled providers when appropriate.
6. **Benchmark:** open `/benchmark`. Begin with **95 completed /2 failed /3 unexecuted**, then compare the same 89 definitive completed cases. Expand full-dataset operational metrics and inspect matrices/coverage. The page cannot start an evaluation.

An optional live demonstration requires available keys, reviewed non-sensitive content and separate per-service consent. Do not repeatedly retry 429/503 or claim configuration/health is a successful live lookup. The Phase 9 Gemini smoke failed with 503; later saved benchmark completions are separate evidence, not a guarantee of current availability.

## Conversation demo

Paste this synthetic transcript in Message mode:

```text
Recruiter: Hello, we reviewed your profile and shortlisted you for an internship.
Student: Will there be an interview?
Recruiter: No interview is required. Your monthly stipend will be Rs. 45,000.
Student: How do I apply?
Recruiter: Pay a refundable registration fee of Rs. 2,999 today.
Student: Can I verify this with HR?
Recruiter: No. This is confidential. Complete the payment immediately.
```

The local timeline's first supported strong checkpoint is the upfront-payment turn. Its retained quote may end at `Rs.` because it reuses the existing detector boundary. Local rules miss the final confidentiality paraphrase; the app must not invent its detection. Grounded provider fixtures test suppression association separately. Source: [fixture](../tests/fixtures/progression.ts), [Phase 7.3 report](PHASE_7_3_PROGRESSION_TIMELINE_REPORT.md).

## Current saved benchmark

100 synthetic cases: 50 scam /40 legitimate /10 ambiguous; rules evaluated all. The 95 provider-completed cases contain 49 scam /40 legitimate /6 ambiguous; binary comparison uses 89 cases. Saved totals: **97 unique case requests /100 attempts**, including three retried cases.

| Paired metric | Rules | Gemini | Hybrid |
| --- | ---: | ---: | ---: |
| Accuracy | 42.7% | 92.1% | 88.8% |
| Precision | 85.4% | 96.0% | 88.9% |
| Recall | 71.4% | 98.0% | 98.0% |
| F1 | 77.8% | 97.0% | 93.2% |
| Coverage | 49.4% | 94.4% | 95.5% |

Do not say hybrid is the overall winner. Zero explicit false negatives excludes abstentions and incomplete cases; one paired scam is missed by both AI modes through abstention. The frozen policy says zero retries while the measurement-era runner used bounded retries; current CLI execution follows the frozen no-retry policy; disclose this protocol deviation and the shared-call latency limitation. All results are project-authored synthetic evaluation, not real-world accuracy. Read-only check: `python scripts/verify-benchmark-results.py`. Details: [benchmark](BENCHMARK.md).

## Fast source/evidence map

| Known criterion | Entrypoints and evidence | Boundary |
| --- | --- | --- |
| Code quality | `app/page.tsx`, `components/workspace-shell.tsx`, `lib/scam/`, strict Zod/TypeScript; [architecture](ARCHITECTURE.md) | No broad rewrite or fabricated CodeRabbit pass |
| Security | `lib/server/scan-request.ts`, consent/privacy/images/adapters, `next.config.ts`, API tests; [security](SAFETY_AND_SECURITY.md) | Heuristic masking, unredacted pixels, process-local limiter, CSP allowances |
| Efficiency | `lib/server/scan.ts`, `lib/benchmark/evaluate.ts`; zero extra Google calls for DNA/checklist/timeline | Browser abort may leave server work; timing is not field/load evidence |
| Testing | `tests/`, `e2e/`, focused `*-e2e/`, `live/`; [testing](TESTING.md) | Phase 9's 382 unit/37 non-live checks are historical; fresh results: 386 unit, 36 Playwright and four live cases |
| Accessibility | Native labels/radios/details, focus/status/reduced motion, historical browser axe/keyboard/mobile | No full WCAG or multi-device certification |
| Problem alignment | Four inputs, supported explanations, scenario-specific prevention/recovery | Does not authenticate senders or guarantee recovery |
| Google Services usage | `lib/server/gemini-provider.ts`, `safe-browsing-provider.ts`; [Google guide](GOOGLE_SERVICES.md) | Optional, consented, quota/availability/terms-dependent |

Reliability, innovation and documentation are additional engineering priorities, not invented official scores. [Documentation index](README.md) points to canonical guides and historical reports. [Refinement report](PHASE_10_1_FINAL_REFINEMENT_REPORT.md) records this revision; [deployment](DEPLOYMENT.md) identifies unresolved public paid-launch controls. No deployment or final archive regeneration occurred here.
