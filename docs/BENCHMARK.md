# Comparative detection benchmark

## Current saved record

Source: `benchmark/results/{results.json,public.json,results.csv,summary.json}`. Last generated **2026-12-06T13:55:11.330Z**. Phase 10.1 inspected these files without running providers or rewriting measurements.

The frozen `phase74-synthetic-v1` dataset contains **100 project-authored synthetic cases: 50 scam, 40 legitimate, 10 ambiguous**. Languages: 65 English, 12 Hindi, 10 Telugu, 13 mixed. These small samples do not establish multilingual accuracy. Rules evaluated all cases; Gemini completed **95**, failed **2**, and left **3** unexecuted. There are **97 unique case requests and 100 attempts**; hybrid shares the same Gemini findings rather than making a second paid call.

Dataset SHA-256: `4542e4921e2feb49a63c1c514ace031ab8e963b4517c5fa1fdcb943ba15db666`.

Policy SHA-256: `a1acb298224e098b2c7e85a68d1e36dc8615d835e49e63113649c9a755fa30f5`.

`benchmark/frozen-manifest.json` records these and twelve detector-file hashes. Dataset, labels, scoring, threshold, policy and saved results remain unchanged during refinement.

## Equivalent completed comparison

All modes below use the same **89 definitive cases: 49 scam and 40 legitimate**. Six additional completed ambiguous cases are reported separately. One failed scam case and four incomplete ambiguous cases are outside this comparison.

| Metric | Rules | Gemini | Hybrid |
| --- | ---: | ---: | ---: |
| TP /TN /FP /FN | 35 /3 /6 /0 | 48 /34 /2 /0 | 48 /31 /6 /0 |
| Accuracy | 42.7% | 92.1% | 88.8% |
| Precision | 85.4% | 96.0% | 88.9% |
| Recall | 71.4% | 98.0% | 98.0% |
| F1 | 77.8% | 97.0% | 93.2% |
| Coverage | 49.4% | 94.4% | 95.5% |
| Abstentions | 45 | 5 | 4 |
| Conditional accuracy, classified cases only | 86.4% | 97.6% | 92.9% |
| False-positive rate, denominator 40 | 15.0% | 5.0% | 15.0% |
| Explicit false-negative rate, denominator 49 | 0.0% | 0.0% | 0.0% |
| Missed scam labels including abstention | 14 | 1 | 1 |

Gemini has higher paired accuracy, precision and F1 than hybrid. Hybrid retains local false positives; no overall winner or real-world performance claim follows from this synthetic comparison.

## Full-set operational accounting

The all-case population has **90 definitive labels**, including the failed scam case, and ten separately tracked ambiguous labels. The three unexecuted cases are ambiguous; there are zero unexecuted definitive cases. Incomplete evaluations are not legitimate predictions.

| Metric | Rules | Gemini | Hybrid |
| --- | ---: | ---: | ---: |
| TP /TN /FP /FN | 36 /3 /6 /0 | 48 /34 /2 /0 | 48 /31 /6 /0 |
| Accuracy, denominator 90 | 43.3% | 91.1% | 87.8% |
| Recall, denominator 50 | 72.0% | 96.0% | 96.0% |
| F1 using full-population recall | 78.3% | 96.0% | 92.3% |
| Coverage | 50.0% | 93.3% | 94.4% |
| Abstain /error /unexecuted, definitive only | 45 /0 /0 | 5 /1 /0 | 4 /1 /0 |
| Missed scam labels including incomplete/abstained | 14 | 2 | 2 |

False-positive IDs: rules/hybrid `L003,L017,L018,L019,L020,L040`; Gemini `L019,L020`. All three modes have no explicit false-negative predictions. The AI modes abstain on scam `S039`; this remains a missed positive, not a safe outcome. The saved rows preserve failed cases separately.

## Definitions and interpretation

The benchmark threshold is **15** on the existing heuristic index; it is not the app's moderate-risk cutoff (30) or fraud probability. Rules with empty evidence abstain. A validated Gemini `no_indicators` context review may classify legitimate. AI-only evidence remains capped at 29 by the production scorer. No weights were tuned for this experiment.

Accuracy = `(TP+TN)/all definitive cases in the population`. Precision = `TP/(TP+FP)`. Recall = `TP/all scam labels in the population`; F1 uses that recall. Coverage = `(TP+TN+FP+FN)/all definitive cases`. Conditional accuracy excludes abstentions/errors/unexecuted cases. Explicit FNR counts only scam-to-legitimate decisions; missed-positive rate additionally includes abstentions and missing evaluations. Undefined denominators render undefined, not a fabricated zero. Confusion matrices include abstain/error/unexecuted columns and exclude ambiguous labels; ambiguous outcomes have their own counts.

## Execution provenance caveat

The frozen policy records **`retries: 0`**. The measurement-era runner in `benchmark/cli.ts` permitted at most one retry for timeout/ambiguous unavailable failures, spaces live starts by at least 6667 ms, and counts attempts toward the cumulative 100-attempt budget. Quota/access errors stop immediately, and previously failed/interrupted saved cases are not retried on resume.

Rows `S025`, `L008` and `L009` each record two attempts. Thus the saved resumed evaluation has **100 attempts for 97 cases** and is not execution under the original no-retry policy alone. The dataset/policy/detector hashes do not certify runner behavior: the CLI is outside the twelve-file detector manifest. Earlier and later outcomes were collected under differing runner retry/spacing settings. Preserve this deviation rather than changing the policy or retrospectively rewriting measurements. Case-level metadata records attempt totals, not every transient response; complete per-attempt forensic reconstruction is unavailable.

## Phase 10.2 prospective correction

The current CLI now enforces **one attempt per case**, matching the frozen no-retry policy. Any provider failure stops future execution; the cumulative budget still includes historical attempts. The pre-correction runner was preserved as `artifacts/phase102/benchmark-runner-before.ts.txt` with its audit-start checksum in the final verification report. No saved row, latency, attempt count, label, threshold or manifest was rewritten.

Thus current reproduction of *new* failures is deliberately not equivalent to the retry-era runner; the existing record remains a mixed-protocol historical measurement. This is both an implementation defect corrected prospectively and an unresolved reproducibility/provenance limitation for past attempts, not an arithmetic discrepancy. Two network-disabled CLI regressions exercise actual timeout/unavailable failures and assert one call/one attempt and 99 remaining cases. The read-only verifier continues to disclose the historical deviation.

## Latency limitations

Rules latency measures local engine work. Gemini timing measures the recorded evaluation attempt and scoring; hybrid timing adds cached-result composition to the same provider result. These are not two independent network calls or end-to-end app timings. On a retried case, the retained latency is the final recorded attempt, not total time/cost across attempts. Spacing, retry backoff, HTTP UI transport, process startup and scheduling are excluded. No performance claim should equate these numbers to user-visible latency or a load-test result.

## Reproduction without changing the record

```powershell
python scripts/verify-benchmark-results.py
npm run benchmark -- --help
```

The Python standard-library verifier checks frozen hashes, public/full equality, unique cases/CSV rows, attempt counters, confusion matrices and full/paired metrics. It reads only, makes no network request and explicitly reports the retry-policy caveat.

`npm run benchmark -- --resume` regenerates artifacts/timestamps even without `--live`; do not use it as a read-only integrity check. The current run has exhausted its 100-attempt ceiling. To independently remeasure later, first preserve the entire existing result directory in a distinct archive outside the active output location. A genuinely fresh output supports `npm run benchmark` for rules-only evaluation. Any live pilot or resume requires separate deliberate opt-in, credentials, available capacity and an explicit cumulative `--max-requests` budget. No live execution is authorized as part of Phase 10.1.

The static `/benchmark` page reads validated `public.json` at build time. Rebuild after approved updates. It has no live execution control. Missing/invalid/non-measured data renders unavailable; it never generates substitute results. Commit the dataset, policy, manifest, CLI and all six result files, including pilot snapshots.

## Limits

Project authors knew the detector taxonomy; known overlap/blind spots can bias selection. Labels are not independently validated, there is no held-out real-world corpus, repeated sampling or significance analysis. Model aliases, quota, load and nondeterminism affect reproduction. URL hints are disabled in the Gemini-only ablation; Safe Browsing is disabled for this experiment. Screenshot interpretation and real malicious-site reputation are not evaluated. The original partial run remains in [Phase 7.4](PHASE_7_4_BENCHMARK_REPORT.md); those older figures must not be presented as the current snapshot.
