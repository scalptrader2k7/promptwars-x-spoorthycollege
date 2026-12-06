# Phase 7.4 — Reproducible Comparative Detection Benchmark

Date: 6 December 2026 (Asia/Calcutta). Scope: Phase 7.4 only; stop before Phase 8.

## 1. Objective and verdict

Implemented a reproducible, frozen synthetic evaluation of rules-only, Gemini-only and shared-call hybrid detection using the existing production components. The runner, validated JSON/CSV artifacts, metric calculations, read-only `/benchmark` view, tests and documentation are complete.

**Measurement status: INCOMPLETE; the cumulative 100-attempt budget is exhausted.** Rules ran on all 100 cases. The original live run completed 28 cases, failed `S022` with a quota/rate-limit response and left 71 unexecuted. A later bounded resume completed 67 additional cases, recorded one further sanitized `invalid_or_unavailable` failure on `A007`, and left `A008`-`A010` unexecuted. The saved record now has 95 completed, 2 failed and 3 unexecuted provider cases; 97 unique case requests and 100 total attempts, including 3 retries. No failed case was silently retried on resume and no missing measurement was invented. This remains incomplete synthetic evidence, not a complete comparative winner or real-world accuracy study.

No detector/risk tuning, new external API, normal Safe Browsing configuration change, credential exposure/rotation/removal, authentication, runtime API endpoint, premium redesign, commit, push or deployment occurred. Existing scanner, Scam DNA, trust checklist and progression features are retained. Frozen hashes verify the production detection files are unchanged.

## 2. Dataset and labelling

- Version: `phase74-synthetic-v1`.
- Composition: **50 scam / 40 legitimate / 10 ambiguous**, 100 unique IDs and distinct inputs.
- Language composition: **65 English / 12 Hindi / 10 Telugu / 13 mixed**.
- Fields: ID, input type, original content, expected classification, scenario category, language, label rationale and an explicit regression marker.
- Modalities: text, email and URL; screenshots are excluded because rules cannot interpret their pixels. Image and reputation performance are not measured separately here.
- Categories include KYC/banking, employment/internships, digital arrest, government impersonation, investments, shopping, credentials, advance fees, remote access, deceptive URL structures, conversations, benign banking/employment/payment/support, scam education, urgent announcements and ordinary communications.
- Names are fictional; domains use reserved example namespaces and IP examples use documentation ranges. No real customer/account data or sensitive credentials are present.

Cases were separately authored for this project rather than copied from existing fixtures. `S050` deliberately represents the documented Phase 7.3 suppression weakness using a new short conversation. Labels use the asserted synthetic scenario: deceptive/coercive requests are scam, established benign/educational workflows legitimate, and insufficient context ambiguous. Benign cases deliberately quote malicious language or share urgency, payment and authority keywords. The labels are **project-authored synthetic expectations, not independently validated real-world ground truth**.

Dataset/policy validation and language-encoding checks occurred before any detector/model evaluation. Labels and final input bytes were then frozen and were not revised after predictions. No generation or relabelling against model outputs occurred.

Dataset SHA-256:

`4542e4921e2feb49a63c1c514ace031ab8e963b4517c5fa1fdcb943ba15db666`

Policy SHA-256:

`a1acb298224e098b2c7e85a68d1e36dc8615d835e49e63113649c9a755fa30f5`

`benchmark/frozen-manifest.json` records these hashes, composition and individual byte hashes of the real detection/provider/scoring/grounding/privacy/pipeline files. The run records their aggregate hash: `0663f170f07806e323cad64636820a03e6e058d5e87107f5a3a8d8e6715c2bcf`. Preserve original file bytes/line endings when reproducing; the CLI refuses checksum mismatches rather than silently refreezing them.

## 3. Three modes and frozen threshold

1. **Rules:** actual `assessDeterministically`, existing evidence deduplication and `scoreEvidence`. No provider is invoked.
2. **Gemini:** actual `createGeminiProvider` using the configured model, original redaction, structured validation and exact original/redacted-source grounding. Its input keeps original fields but supplies no extracted URL list, so deterministic URL hints do not enter AI-only inference. Only grounded AI-provenance evidence reaches the unchanged scorer. Deterministic/reputation/null-source findings are excluded from this text comparison.
3. **Hybrid:** actual `runScan`, injected with the already validated Gemini result; its production rules, deduplication, score, guidance, DNA, checklist and timeline composition run normally. This second adapter invocation returns cached findings and makes no external request. Safe Browsing consent is false and its injected port throws if accidentally called.

Policy `phase74-policy-v1` fixes an alert threshold of **score >=15** for all three modes. Assessed scores below 15 and validated `no_indicators` outcomes classify negative. Insufficient evidence abstains. A failed/invalid provider marks Gemini and hybrid incomplete/error, never legitimate; separately observable rules remain available. Production fallback results are therefore not misrepresented as completed comparative AI/hybrid evaluations.

This is a benchmark alert convention, **not** the application's moderate-risk cutoff of 30, a changed application score or a fraud probability. It was chosen and frozen before evaluation. AI-only inference is capped at 29 by the production scorer and cannot reach the normal moderate-risk cutoff. Rules-only empty evidence abstains, whereas validated Gemini context reviews can yield a negative no-indicator outcome. These unavoidable architectural differences are part of the evaluation, not corrected away.

The hybrid ablation shares a Gemini call without local URL hints. Normal hint-assisted production hybrid behavior may differ on URLs; the report does not pretend these are independent AI calls or exact normal HTTP latency measurements.

## 4. Metrics and abstentions

Primary binary metrics use **all 90 definitive labels**, not just completed calls. The ten ambiguous labels are separate. Let P=50 scam labels and N=40 legitimate labels. TP/TN/FP/FN below count explicit binary predictions only; every other outcome retains its own confusion-matrix column.

- Accuracy = (TP+TN)/90. Every abstention, provider error and unexecuted case contributes no correct classification.
- Precision = TP/(TP+FP), measuring issued positive alerts.
- End-to-end recall = TP/P, including missed, abstained, failed and unexecuted positives in the denominator.
- Reported end-to-end F1 = harmonic mean of this precision and end-to-end recall. It is not the classified-only F1 that would silently discard unresolved cases.
- FPR = FP/N. Explicit-negative FNR = FN/P. A separate **missed-positive rate** = (P-TP)/P captures all positive abstentions/errors/unexecuted cases. FNR=0 alone is therefore not evidence of perfect sensitivity.
- Assessment coverage = (TP+TN+FP+FN)/90. Abstention rate = explicit abstentions/90. Errors and unexecuted counts are displayed separately.
- Conditional accuracy and conditional recall apply only to issued binary predictions and are explicitly secondary; they must be read with coverage.
- Undefined zero-denominator metrics serialize as `null` and render as `Undefined`, never fabricated 0 or 100 percent.
- Median uses the arithmetic midpoint for an even sample count. P95 uses nearest rank `ceil(.95*n)`. Timings include attempted failures, omit unexecuted cases, and have separately reported sample sizes.

Per-category descriptive aggregates are emitted in `summary.json` only when there are at least five definitive labels. Category groups often contain only one true class; undefined specificity/recall denominators remain null. These small samples are not statistically reliable category rankings. Smaller categories are not reported as performance estimates.

## 5. Controlled execution

- Environment: existing Windows/PowerShell project, Node **24.18.0**, installed SDK `@google/genai` **3.7.0**.
- Actual configured model: **`gemini-3.5-flash-lite`**. No model/prompt switch was made to improve results.
- Explicit CLI `--live` opt-in; existing server key loaded privately, never printed or written into artifacts.
- Pilot: `--live --pilot --max-requests 10`; fixed IDs `S001,S009,S014,S024,S050,L001,L006,L017,L023,A001`. All **10 completed / 0 failed**. Its records are preserved in `pilot-results.json` and `pilot-summary.json`.
- Full continuation: `--live --resume --max-requests 100`; budget is cumulative including the pilot, not 100 additional calls.
- Live concurrency **1** and at least **6667 ms between provider request starts** (maximum 10 starts per minute), existing **12-second provider deadline**, **4096 output-token cap**. The runner allows at most one retry per case for timeout or ambiguous-unavailable outcomes; quota/access errors are not retried. Every attempt counts against the cumulative budget of 100.
- The original `S022` request received a sanitized quota/rate-limit failure; the later `A007` request ended as `invalid_or_unavailable` with no retry because the cumulative budget was exhausted. The adapter does not preserve whether the quota was daily or minute-based, and the second category does not establish a more specific cause. No cause or reset time is invented.
- Resume verifies dataset/policy/detector/model/case identity, skips completed and failed/interrupted requests, and only executes missing cases with live opt-in and remaining cumulative budget. A file lock excludes concurrent runs. Each call is reserved to disk before dispatch; a process crash leaves an explicit interrupted/error record instead of silently retrying it.
- Writes are atomic per file; raw provider replies/errors/headers are not retained. Serialization has a strict whitelist and a configured-secret check. CSV cells use fixed/validated values and proper quoting.
- The bounded live resume preserved prior rows and reserved/persisted each attempt before dispatch. It reached the cumulative budget of **100 attempts**; 3 ambiguous cases remain unexecuted. A resume skips the already failed/interrupted `S022` and `A007` rows.

## 6. Actual measured results

All-definitive-label accounting (90 cases; remaining AI evaluations are incomplete):

| Metric | Rules only | Gemini only | Hybrid, shared call |
| --- | ---: | ---: | ---: |
| TP / TN / FP / FN | 36 / 3 / 6 / 0 | 48 / 34 / 2 / 0 | 48 / 31 / 6 / 0 |
| Accuracy, all 90 | 43.33% | 91.11% | 87.78% |
| Precision | 85.71% | 96.00% | 88.89% |
| Recall, all 50 scam labels | 72.00% | 96.00% | 96.00% |
| End-to-end F1 | 78.26% | 96.00% | 92.31% |
| False-positive rate | 15.00% | 5.00% | 15.00% |
| Explicit-negative FNR | 0.00% | 0.00% | 0.00% |
| Missed-positive rate, all unresolved included | 28.00% | 4.00% | 4.00% |
| Binary assessment coverage | 50.00% | 93.33% | 94.44% |
| Explicit abstentions / rate | 45 / 50.00% | 5 / 5.56% | 4 / 4.44% |
| Provider errors, definitive cases | 0 | 1 | 1 |
| Unexecuted definitive cases | 0 | 0 | 0 |
| Conditional accuracy, binary predictions only | 86.67% | 97.62% | 92.94% |

These all-case numbers penalize unavailable AI results. They cannot be read as a complete head-to-head accuracy ranking. Gemini produced two false positives (`L019`,`L020`) among 40 definitive legitimate labels; hybrid produced six. These project-authored synthetic observations do not establish real-world specificity.

Expanded confusion matrices (actual label rows; prediction/outcome columns):

| Mode / actual | Scam | Legitimate | Abstain | Error | Unexecuted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rules / scam | 36 | 0 | 14 | 0 | 0 |
| Rules / legitimate | 6 | 3 | 31 | 0 | 0 |
| Gemini / scam | 48 | 0 | 1 | 1 | 0 |
| Gemini / legitimate | 2 | 34 | 4 | 0 | 0 |
| Hybrid / scam | 48 | 0 | 1 | 1 | 0 |
| Hybrid / legitimate | 6 | 31 | 3 | 0 | 0 |

Ambiguous cases, excluded from binary metrics:

| Mode | Scam | Legitimate | Abstain | Error | Unexecuted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rules | 0 | 1 | 9 | 0 | 0 |
| Gemini | 0 | 2 | 4 | 1 | 3 |
| Hybrid | 0 | 2 | 4 | 1 | 3 |

`A001` received a negative AI/hybrid prediction despite its deliberately ambiguous expected label. That is reported separately and is not counted as a true negative or correctness claim.

### Same completed cases, explicitly secondary

The completed common subset contains **49 scam / 40 legitimate / 6 ambiguous** cases; binary metrics below use its **89 definitive cases**. It includes every legitimate case and 49 of 50 scam cases, but remains a selected synthetic subset rather than independent evaluation data.

| Metric | Rules only | Gemini only | Hybrid |
| --- | ---: | ---: | ---: |
| TP / TN / FP / FN | 35 / 3 / 6 / 0 | 48 / 34 / 2 / 0 | 48 / 31 / 6 / 0 |
| Accuracy | 42.70% | 92.13% | 88.76% |
| Precision | 85.37% | 96.00% | 88.89% |
| Recall | 71.43% | 97.96% | 97.96% |
| F1 | 77.78% | 96.97% | 93.20% |
| Coverage | 49.44% | 94.38% | 95.51% |

The completed-subset results are observations on this project-authored synthetic data, **not** real-world accuracy, statistical significance or independent validation. Selection, limited labels and architectural differences preclude a general model ranking; hybrid was not forced to outperform Gemini.

## 7. Error analysis and trade-offs

- Rules false positives: **L003,L017,L018,L019,L020,L040**. Examples include a requested lost-card suspension, classroom quotes about OTP/arrest/secrecy/investments, and documentation demonstrating URL userinfo. Local clause/keyword rules can flag quoted threats or demands despite the surrounding benign explanation.
- Gemini false positives: **L019,L020**. Hybrid retains the six rules false positives above; the additional completed legitimate examples do not eliminate the deterministic-rule trade-off.
- No explicit negative predictions on scam labels occurred. Rules nevertheless missed **14 scams by abstaining**: `S004,S005,S009,S014,S015,S019,S024,S029,S034,S038,S039,S043,S046,S050`. These include all eleven Hindi/Telugu scam texts, a split-clause credential request, an inheritance clearance-fee paraphrase, and verification suppression without explicit local-rule wording. They are operational misses, not silently excluded successes.
- **S050**: rules abstained with no score/evidence. Actual Gemini produced grounded `payment_request`, `avoid_verification` and `urgency` findings; Gemini and hybrid both scored **29** and raised an alert at the frozen threshold. This demonstrates the documented local weakness on this case, not a general accuracy guarantee. The detector was not patched against it.
- **L017**: an educational quotation of “send your OTP immediately” triggered local findings. Gemini classified the educational message negative, but hybrid retained the rules contribution and therefore produced a false positive. A validated no-indicator review does not cancel deterministic findings. This is a measured trade-off of the current architecture.
- Rules are fast and provider-independent, but abstain on most legitimate messages because absence of rules evidence is not a benign assessment. Gemini supplied context/negative coverage and detected selected multilingual/paraphrased scams; the incomplete and biased sample cannot establish general multilingual performance.
- Gemini/hybrid operationally missed **2 scam labels** in the definitive full-set metrics: one abstention and the `S022` provider error. Three unexecuted cases are ambiguous labels, so they are excluded from binary metrics but remain visible in the separate ambiguous-case accounting.

## 8. Latency and API usage

| Mode | Timed cases | Median | P95 | Interpretation |
| --- | ---: | ---: | ---: | --- |
| Rules | 100 | 0.0798 ms | 0.6090 ms | Actual local deterministic-engine execution |
| Gemini | 97 | 1237.4412 ms | 2680.4479 ms | One recorded timing per unique provider case, includes failures and final retry outcomes |
| Hybrid | 97 | 1238.7193 ms | 2681.7454 ms | Shared provider duration + actual cached-result production-pipeline composition |

There were **97 unique Gemini case requests across 100 attempts: 95 completed, 2 failed and 3 retry attempts**, shared across the two AI modes, and **0 Safe Browsing calls**. Hybrid did not cause another 97 external requests. Gemini and hybrid latency samples are correlated, not independently measured end-to-end HTTP latencies. Startup, initial normalization, configured spacing, queueing and HTTP request/response transport are outside the comparison. Unexecuted cases have null latency, not zero. Retries are included in the request budget, but timing summaries retain one result timing per case. Exact values and completed-subset timings are in `summary.json`.

## 9. Reproduction and artifact interpretation

```powershell
npm run benchmark -- --help
npm run benchmark -- --resume
python scripts/verify-benchmark-results.py
node scripts/check-benchmark-secrets.mjs
```

The no-live resume verifies hashes and reproduces derived JSON/CSV summaries from preserved measurements without paid requests. On a fresh/archived output directory:

```powershell
npm run benchmark
npm run benchmark -- --live --pilot --resume --max-requests 10
npm run benchmark -- --live --resume --max-requests 100 --concurrency 1 --interval-ms 6667
```

The first command runs all rules with zero provider calls; `--resume` then preserves those timings. To start a new independent live run, archive `benchmark/results/` first using a distinct destination; existing results are never automatically overwritten. Live starts are sequential, at least 6667 ms apart, and the total attempt budget includes bounded retries. Do not retry saved failures from this run. The current record has three unexecuted ambiguous cases and has exhausted its cumulative budget; `S022` and `A007` remain failed.

`results.json` is the strict per-case/mode record, `results.csv` has **300 mode rows**, `summary.json` has full and explicitly paired-subset metrics plus descriptive category aggregates, and `public.json` is the sanitized UI input. Pilot snapshots remain separate. Logs contain sanitized progress/summary values, not raw replies or credentials. No response text, secret, header or upstream error body is published. Independent Python verification reconciles JSON/CSV, matrices and denominators.

`/benchmark` is a static read-only page generated from validated `public.json`; missing/invalid or infrastructure-test-origin artifacts render unavailable. After regenerating measurements, rebuild to refresh this view. Accessible tables, keyboard-scrollable mobile regions and text labels expose metrics, confusion matrices, incomplete counts, coverage and limitations. The public UI cannot execute a benchmark.

## 10. Files created or modified

Created: `benchmark/dataset.json`, `policy.json`, `frozen-manifest.json`, `cli.ts`; sanitized results/pilot artifacts and progress logs under `benchmark/`; `lib/benchmark/{contracts,evaluate,metrics,serialize}.ts`; `components/benchmark-results.tsx`; `app/benchmark/page.tsx`; `tests/benchmark.test.tsx`; `benchmark-e2e/benchmark.spec.ts`; `playwright.benchmark.config.ts`; `scripts/benchmark.mjs`, `check-benchmark-secrets.mjs`, `check-benchmark-browser.py`, `verify-benchmark-results.py`; this report; synthetic screenshots under `artifacts/phase74/`.

Modified: `package.json` (CLI command only), `.gitignore` and `eslint.config.mjs` (generated `.benchmark/` bundle exclusion), `components/workspace-shell.tsx` (labelled evaluation navigation), `README.md`, `docs/JUDGE_GUIDE.md`. Existing browser checks regenerated their prior synthetic screenshots. No dependency install or detector/provider implementation change was made. The CLI uses esbuild already installed through Vite and stubs only the Next server-only marker for the isolated local bundle; production server boundaries remain unchanged.

Applied installed Gemini development, frontend-design and webapp-testing skills. Reviewed the available spreadsheet/data-analysis skill and honored its exclusion for a runner/report as primary output; used pure typed metric code plus independent standard-library Python checks instead of adding an unrelated workbook. Existing architecture/API/risk/security documents and Phase 6/7.1/7.2/7.3 reports informed implementation. No subagents or new external review API were used.

## 11. Verification

Final verification (benchmark evaluations are measurements, not software-test pass counts):

| Check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Dedicated benchmark regression | 26 | 0 | 0 |
| Full unit/API/UI suite, 19 files | 382 | 0 | 0 |
| Targeted UI/accessibility + benchmark after navigation fix, 2 files | 64 | 0 | 0 |
| Targeted benchmark desktop/mobile Playwright | 2 | 0 | 0 |
| Existing Scam DNA/trust/progression browser regression | 4 | 0 | 0 |
| Existing full production browser/API suite | 10 | 0 | 0 |
| Native Python benchmark browser check | 1 | 0 | 0 |
| Independent JSON/CSV metric verification | 1 | 0 | 0 |

Dedicated/targeted unit counts are subsets of the 382 full-suite tests. Final browser verification comprises **17 browser tests/checks**, all passing. Benchmark-page axe found zero violations; existing scanner axe also passed after correcting the new navigation landmark. No additional live provider test suite was run beyond the budgeted benchmark.

Lint, explicit typecheck and production build passed. Client-secret verification checked **12 production JS assets / 2 configured secrets / 0 matching files**. Benchmark artifact secret verification checked **10 files (6 JSON/CSV +4 logs) / 2 configured secrets / 0 matching files**, including UTF-16 PowerShell log decoding. `git diff --check` and explicit new-file whitespace verification passed.

Earlier failures and corrections: initial targeted infrastructure run had **23 passed / 1 failed** because its fake quotation violated structural span length before the intended grounding test; its length was corrected and a separate deterministic-provenance case added. Initial typechecks caught a duplicate summary property and wrong Playwright Request method accessor. Initial lint found the generated CLI bundle and one JSX apostrophe; the generated directory is now ignored and JSX escaped. First existing feature-browser run had **0 passed /4 failed**, and first production-browser run **8 passed /2 failed**, all caused by the new scanner link being outside a landmark. It was moved into labelled navigation, then the affected UI/browser suites passed. Visual review also widened benchmark tables to preserve words/numbers inside keyboard-scrollable mobile regions. A Python browser recheck failed its overflow assertion against a stale production process left by the Windows server helper after rebuilding; restarting the verified isolated server with the current build resolved it, and the same check passed. Rebuilds/rechecks were limited to these real corrections; no detection tuning or repeat paid calls occurred.

Screenshots: [desktop](../artifacts/phase74/benchmark-desktop.png), [mobile](../artifacts/phase74/benchmark-mobile.png), [native Python mobile](../artifacts/phase74/benchmark-python-mobile.png). Visual QA verified table readability/scrolling, no document overflow, visible incomplete state and clear dataset/methodology limits. Automated accessibility checks are not full certification.

## 12. Limitations and judge demonstration

The dataset is small, synthetic, project-authored and not independently labelled. Knowledge of the existing taxonomy and deliberate inclusion of known weaknesses can bias case selection. No holdout corpus, repeated-model sampling, confidence intervals or significance claims are justified. Fixed temperature does not guarantee identical future service outputs; actual model version behind an alias, provider load and quotas can change. The selected completed subset has only four legitimate examples and is not representative. Reserved URLs cannot establish actual malicious website reputation, and no destination is visited. The no-hints shared-call ablation, existing score caps, different assessability semantics and non-independent latency measurements limit conclusions.

For judges: start the built app, follow **View measured detection benchmark**, point out the current 95/2/3 incomplete status before discussing numbers, read coverage beside accuracy, compare the same-completed subset with its explicit selection warning, and inspect `S050` versus `L017` in results/dataset files. Explain why hybrid retains educational false positives and why no general winner is claimed. Show the frozen checksums, pilot snapshot, 300-row CSV and no-live reproduction command. Do not execute paid calls from the demonstration UI.

**Readiness: implementation and reproducible partial evidence ready; complete live comparative measurement remains quota-limited.** Phase 7.4 deliverables are complete under the explicitly permitted partial-results condition. Stop before Phase 8.
