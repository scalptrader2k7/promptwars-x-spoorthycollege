# Phase 7.3 — Scam Progression Timeline Report

Date: 6 December 2026 (Asia/Calcutta). Repository: `hackathon-starter`.

## Result and scope

Implemented an evidence-grounded conversation timeline within the existing Message scanner. Existing scanner modes, scoring, Scam DNA, Interactive Trust Verification, consent, redaction and provider budgets are preserved. No extra Gemini request, new external API, storage, authentication, benchmark, premium redesign, commit, push or deployment was introduced. No credentials were exposed, rotated or removed. Prior working-tree changes were retained.

Read AGENTS.md, architecture/API/security/testing documentation and Phase 6/7.1/7.2 reports; verified actual code instead of relying on historical test counts. Applied frontend-design and webapp-testing skills. Inspected the code-review skill and performed a local evidence/privacy/rendering review. CodeRabbit executable discovery resolved no command: its availability remains unknown and no external CodeRabbit review ran. Existing security/provider regression tests provide automated verification. No external documentation/API call was necessary.

## Implementation and evidence validation

- `recognizeConversation` accepts explicit speaker labels, recruiter/customer exchanges, bracketed WhatsApp timestamps and date/time-dash exports. Continuation lines remain in the preceding message. Literal speakers/timestamps, submitted order and original UTF-16 offsets are retained, including Unicode and CRLF. At least two turns/two supplied speaker labels are required, with a 100-turn cap. Unlabelled exchanges, mixed formats, known prose headers and preambles do not produce invented boundaries.
- `buildProgressionTimeline` consumes existing validated, deduplicated evidence. An exact original `content` quotation must lie wholly inside a recognized turn. Null/image spans, other source fields, cross-turn spans and unsupported quotes are excluded. Findings are ordered by original turn and source start; existing Scam DNA evidence IDs supply per-turn tactics.
- Optional observed stages cover urgency/intimidation, credentials, upfront fees, attractive offers, authority claims, suppression of verification and remote access. No mandatory sequence, inferred intent or prediction is imposed. Ordinary initial contact/rapport remains neutral context. Generic payment-route findings without fee/deposit/upfront wording do not become upfront-payment stages.
- Every checkpoint contains turn reference, evidence IDs, exact quote, explanation and defensive recommendation. Credentials, upfront fees, threats, suppression and remote access are strong defensive checkpoints; urgency, rewards and authority receive pause/verify advice. The first strong checkpoint is selected or its reference remains null. These are action labels, not fraud probabilities or conclusive verdicts.
- `progressionTimelineSchema` is strict, typed and bounded. The assessment refinement reconstructs the canonical projection and compares schema-normalized structures. This validates original labels/timestamps, ordering/offsets, stages/tactics/evidence/turn IDs, quotes, recommendations and earliest selection together. HTTP and browser response validation inherit it. The field is optional for legacy assessment producers; `runScan` always returns it.
- The accessible vertical ordered list uses existing slate/blue/white tokens, labelled danger checkpoints, quotations and evidence provenance. Single-message and other scanner modes omit it. Ambiguous/insufficient-evidence transcripts receive compact explanations without an empty list. All supplied text remains inert React text. No provider, scoring or dependency implementation changed.

## Exact required scenario

`tests/fixtures/progression.ts` preserves the unchanged seven-line scenario and is shared by integration/browser tests. All seven turns are recognized. Local evidence supports the registration-fee request in **turn 5**, the earliest strong checkpoint. Earlier messages remain neutral; the stipend alone is not labelled fraudulent. The original risk object is preserved exactly.

Existing local rules do not identify the final “No. This is confidential. Complete the payment immediately.” reply as suppression because it lacks their explicit do-not/contact wording. The timeline does not fabricate that finding. A separate synthetic provider fixture supplies one grounded suppression finding for the exact turn-7 quotation, verifies its association/provenance and exactly one consented provider invocation. No live Gemini call is made and the scenario is not rewritten. The local fee quotation ends at `Rs.` because that is the existing clause detector's evidence boundary; it is not extended artificially.

## Files changed for this phase

Created:

- `lib/scam/conversation.ts`
- `lib/scam/progression.ts`
- `components/scanner/progression-timeline.tsx`
- `tests/progression-timeline.test.tsx`
- `tests/fixtures/progression.ts`
- `scam-dna-e2e/progression.spec.ts`
- `scripts/check-progression-browser.py`
- This report and four screenshots under `artifacts/phase73/`.

Modified:

- `lib/scam/contracts.ts` — contract and canonical validation.
- `lib/server/scan.ts` — local projection after existing evidence/DNA composition.
- `components/scanner/scan-results.tsx` — timeline after evidence breakdown.
- `docs/ARCHITECTURE.md`, `docs/SCANNER_API.md` — architecture and response contract.

Existing browser suites also regenerated their prior synthetic screenshot artifacts during verification. No user content was used.

## Verification results

Final completed runs:

| Check | Passed | Failed | Skipped | Scope |
| --- | ---: | ---: | ---: | --- |
| Dedicated Vitest regression | 29 | 0 | 0 | Recognition/order, WhatsApp, multiline/Unicode/CRLF, ambiguous boundaries, exact scenario, multiple findings, earliest checkpoint, legitimate/single messages, no invented stages, grounding, provider failure/call count, risk preservation, invalid contracts, UI/inertness |
| `npm test` | 356 | 0 | 0 | 18 files; full unit/API/UI suite including the 29 dedicated tests |
| `npx playwright test --config playwright.scam-dna.config.ts` | 4 | 0 | 0 | 2 new progression cases plus Scam DNA and trust checklist regressions |
| `npm run test:e2e:production` | 10 | 0 | 0 | Existing production browser/API/axe/keyboard/mobile/host suite |
| `npm run test:e2e:failures` | 3 | 0 | 0 | Provider-unavailable/disabled/offline flows |
| `npm run test:e2e` | 10 | 0 | 0 | Full development browser/API/UI suite, three workers |
| Python Playwright targeted browser check | 1 | 0 | 0 | Real production UI/HTTP: 390px, order, turn-5 checkpoint, keyboard checklist, displayed score and no page errors |

The dedicated counts are subsets of larger suites. Final totals comprise **356 unit/API/UI tests and 28 browser tests/checks**, all passing, zero failed/skipped. New desktop/mobile browser axe checks found zero violations. Targeted desktop browser monitoring observed no external browser requests; local-only integration asserts zero provider calls.

| Non-test check | Final result |
| --- | --- |
| `npm run lint` | Passed; 0 errors / 0 warnings |
| `npm run typecheck` | Passed; 0 TypeScript errors |
| `npm run build` | Passed; production routes `/`, `/_not-found`, `/api/analyze`, `/api/health`, `/api/scan` |
| `node scripts/check-client-secrets.mjs` | Passed; 10 production client assets / 2 configured secrets / 0 matching files; values never printed |
| `git diff --check` and added-file whitespace checks | Passed |

Earlier development failures were corrected: the first dedicated run had 28 passed / 1 failed / 0 skipped because its earliest-reference mutation assigned an unchanged value; it now assigns an invalid reference. Initial typechecks caught strict array-index typing, and the first lint run caught one optional-chain assertion. The initial Python check failed before assertions because Python Playwright expected a different browser revision; it now reuses the installed repository Chromium and passes. These are recorded separately from final passing counts. No full unit/browser suite needed repeating to conceal a regression. No live Google or additional expensive full-suite verification ran.

## Browser evidence

- [Desktop timeline](../artifacts/phase73/timeline-desktop.png)
- [Mobile timeline, 390px viewport](../artifacts/phase73/timeline-mobile.png)
- [Compact insufficient-evidence state](../artifacts/phase73/timeline-insufficient.png)
- [Independent Python browser mobile check](../artifacts/phase73/timeline-python-mobile.png)

Visually inspected the mobile image: readable wrapped evidence IDs/quotes, explicit checkpoint labels, clear order and no horizontal overflow. Browser interaction verifies keyboard checklist operation and preserved displayed risk score. Screenshots contain only synthetic content.

## Limitations and readiness

Recognition is conservative and heuristic. Unsupported exports, unlabelled alternating prose, mixed formats, system lines/preambles and over-100-turn transcripts may be unavailable. Some colon-formatted prose can resemble speaker labels. Labels/timestamps are unverified and never reorder messages. English local indicators can miss contextual dependencies or flag benign requests. Existing evidence deduplication retains selected findings instead of every repeated occurrence: the timeline reflects surviving supported spans, not an exhaustive reconstruction. It never infers cross-turn intent or future actions. Initial contact/trust building remain neutral without supporting findings.

Provider observations remain AI inference under existing original/redacted-source grounding. Timeline quotes are existing original evidence already returned to the requesting client; the timeline is never sent to a provider. Local-only analysis runs on this app's server, not offline. Axe plus keyboard/mobile checks are bounded accessibility evidence, not full certification. No detection benchmark or real-world accuracy claim is made.

**Readiness verdict: READY for the requested Phase 7.3 scope**, subject to the stated recognition/detector limitations. Phase 7.3 is complete. Further expensive full-suite verification is reserved for Phase 9 unless a regression warrants it.
