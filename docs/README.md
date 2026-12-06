# Documentation index

Use these guides for current behavior and configuration. Saved measurements come from the artifacts themselves; execution outcomes belong to the phase that actually ran them. Phase 10.1 does not establish a comprehensive release pass; current verification is recorded in [Phase 10.2](PHASE_10_2_FINAL_VERIFICATION_REPORT.md).

## Current technical guides

| Guide | Authoritative subject |
| --- | --- |
| [Project README](../README.md) | Product, setup, screenshots, compact results and evaluation mapping |
| [Phase 10.2 final verification](PHASE_10_2_FINAL_VERIFICATION_REPORT.md) | Current test evidence, package receipt and deployment-mode verdicts |
| [Architecture](ARCHITECTURE.md) | Request lifecycle, module boundaries and efficiency decisions |
| [Scanner API](SCANNER_API.md) | Consent, JSON/multipart contracts, status/error semantics |
| [Risk methodology](RISK_METHODOLOGY.md) | Weights, correlation groups, caps, null and no-indicator states |
| [Security and privacy](SAFETY_AND_SECURITY.md) | Controls, sensitive-data boundaries and abuse limitations |
| [Google services](GOOGLE_SERVICES.md) | Current Gemini/Safe Browsing configuration and degradation |
| [Benchmark](BENCHMARK.md) | Latest saved results, denominators, provenance and reproduction |
| [Testing](TESTING.md) | Commands, category boundaries and Phase 10.2 verification plan |
| [Deployment](DEPLOYMENT.md) | Vercel setup, environment scope and public-launch gates |
| [Judge guide](JUDGE_GUIDE.md) | One-minute orientation and synthetic demonstration |
| [Known limitations](LIMITATIONS.md) | Implemented boundaries and future-only scope |
| [Design system](../DESIGN.md) /[product context](../PRODUCT.md) | Approved visual identity and interface constraints |

## Historical supporting evidence

Historical reports intentionally retain older test counts, screenshots, configuration decisions and incomplete benchmark snapshots. Their previous “current” claims apply to their recorded phase, not the latest source. Do not copy setup instructions or coverage counts from them over the current guides.

- [Phase 2](PHASE_2_REPORT.md), [Phase 3](PHASE_3_REPORT.md), [Phase 3.2](PHASE_3_2_REPORT.md): domain foundation and provider diagnostics.
- [Phase 4](PHASE_4_REPORT.md), [Phase 4.1](PHASE_4_1_REPORT.md), [assessment UAT](ASSESSMENT_UAT_REPORT.md): real scanner, origin/focus fixes and outcome semantics.
- [Phase 5 independent audit](PHASE_5_INDEPENDENT_AUDIT.md), [Phase 6 remediation](PHASE_6_REMEDIATION_REPORT.md): historical findings and corrections. Local ignored credentials are not by themselves evidence of exposure; later reports qualify earlier classifications.
- [Scam DNA](PHASE_7_1_SCAM_DNA_REPORT.md), [Trust Verification](PHASE_7_2_TRUST_VERIFICATION_REPORT.md), [Progression Timeline](PHASE_7_3_PROGRESSION_TIMELINE_REPORT.md): implementation and regression evidence.
- [Phase 7.4 benchmark](PHASE_7_4_BENCHMARK_REPORT.md): initial frozen experiment and original partial run. The [current benchmark guide](BENCHMARK.md) documents the later resume and retry deviation.
- [Phase 8 UI/UX](PHASE_8_UI_UX_REPORT.md): design decisions, verified synthetic screenshots and tooling limitations.
- [Phase 9 release audit](PHASE_9_FINAL_RELEASE_REPORT.md): historical full verification and later addenda, including the live-service gap.
- [Gemini compatibility history](GEMINI_COMPATIBILITY.md): prior model/SDK investigations; [Google services](GOOGLE_SERVICES.md) is the current configuration source.
- [Phase 10.1 refinement](PHASE_10_1_FINAL_REFINEMENT_REPORT.md): this revision's change/removal register, focused checks and Phase 10.2 handoff.

## Updating documentation

Update canonical guides when behavior changes. Preserve historical reports instead of replacing their measurements. Derive benchmark counts and percentages from saved rows and verify them read-only. Date new execution evidence, name mocks versus real providers, and identify skipped/failed checks. Screenshots must contain synthetic/non-sensitive data and disclose historical or fixture-only states. Refresh the final archive only after final verification.
