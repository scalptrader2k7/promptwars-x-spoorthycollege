# Assessment UAT Corrections and Phase 4.2 Verification Report

Date: 6 December 2026 (Asia/Calcutta). Repository: `hackathon-starter`, branch `main`. Scope: functional MVP corrections and verification only; no redesign, new features, Phase 5 work, commit, push, or deployment.

## 1. Original User Acceptance Failures

Inspection of earlier UAT behavior (captured in [the pre-fix assessment screenshot](../artifacts/assessment/pre-fix-assessment.png)) identified three functional and diagnostic issues:

1. **Legitimate reviewed content conflated with insufficient evidence:** Submitting a clear, benign message (*"The college library will close at 5 pm on Friday. Please return borrowed books at the desk. No payment or account details are required."*) with consented Gemini analysis completed (`Gemini: completed`, `Availability: available`) still rendered **`? Insufficient evidence`** and **`No score available`** because `scoreEvidence` only checked whether `evidence` was empty.
2. **Conflated Safe Browsing availability states:** When URL reputation was unrequested or disabled by server flag (`SAFE_BROWSING_ENABLED=false`) despite a configured key, provider metadata collapsed into **`not_configured`** rather than distinguishing **`not_checked`**, **`disabled`**, and **`not_configured`**.
3. **Next.js development issue indicator:** The user's interactive browser session reported hydration mismatch warnings involving `fdprocessedid` attributes in the Next.js development issue indicator.

## 2. Low Detected Risk vs. Insufficient Evidence Correction

- **Schema & contracts ([`lib/scam/contracts.ts`](../lib/scam/contracts.ts)):** Added `contextReviewSchema` (`not_assessed | insufficient_context | assessable`, grounded `source` span, `provenance: "ai_inference"`) and `risk.status = "no_indicators"` (`score: null`, `severity: "low"`, `evidenceIds: []`). `assessmentSchema.superRefine` enforces that `no_indicators` is valid only when Gemini completed, `contextReview.status === "assessable"` with an exact `content`-field quotation, and `evidence.length === 0`.
- **Grounded context review ([`lib/server/gemini-provider.ts`](../lib/server/gemini-provider.ts), [`lib/server/scan.ts`](../lib/server/scan.ts)):** Gemini outputs a separate `contextReview` judgement for `text`/`email` scans. The adapter verifies the quotation against **both** original and redacted `content` and automatically discards `assessable` coverage (`NO_CONTEXT_REVIEW`) if any risk finding was rejected or ungrounded, or for `url` / `screenshot` inputs.
- **Deterministic scoring ([`lib/scam/scoring.ts`](../lib/scam/scoring.ts)):** Existing positive weights, correlation-group maximums, AI caps, and thresholds are unchanged. Empty-evidence `text`/`email` scans with validated `assessable` coverage return `status: "no_indicators", severity: "low", score: null`; genuinely ambiguous inputs (`"gpay tax smt"`), unreviewed inputs, local-only empty scans, URL-only no-match scans, and screenshots without risk findings remain `insufficient_evidence` (`score: null`).
- **UI rendering ([`components/scanner/scan-results.tsx`](../components/scanner/scan-results.tsx)):** Renders **`Low detected risk — no scam indicators found`** and **`No numerical index assigned`** when `risk.status === "no_indicators"`, along with the grounded `Context review (AI inference, not independent verification)` quotation and explicit non-safety disclaimer.

## 3. Safe Browsing Availability & Runtime Enablement

- **Distinct availability states:** [`lib/server/safe-browsing-provider.ts`](../lib/server/safe-browsing-provider.ts) and [`lib/server/scan.ts`](../lib/server/scan.ts) distinguish:
  - `not_checked` — user did not opt in or no eligible public URLs were supplied.
  - `disabled` — `SAFE_BROWSING_API_KEY` is present, but `SAFE_BROWSING_ENABLED !== "true"`.
  - `not_configured` — `SAFE_BROWSING_API_KEY` is absent.
  - `available` / `unavailable` — active lookup outcome or transient failure.
- **Non-commercial runtime enablement (Phase 4.2):** Verified that [`components/scanner/consent-controls.tsx`](../components/scanner/consent-controls.tsx), [`lib/scam/scan-contracts.ts`](../lib/scam/scan-contracts.ts), and [`components/scanner/scan-results.tsx`](../components/scanner/scan-results.tsx) satisfy all required disclosures (4-byte hash-prefix privacy notice, residual leak risk, unchecked opt-in, non-commercial notice, `Advisory provided by Google` attribution link, curated learn-more links, no-match caveats, and 30-minute/TTL expiry hiding). Enabled `SAFE_BROWSING_ENABLED=true` in the Git-ignored `.env.local` while keeping `.env.example` (`SAFE_BROWSING_ENABLED=false`) default-off for unconfigured installations.
- **Both states tested reproducibly:**
  - `live-e2e/scanner.spec.ts` verifies **enabled** Safe Browsing in both production (`port 3001`) and development (`port 3000`): missing consent (`not_checked`), `https://example.com/` (`no_known_match`), and `https://testsafebrowsing.appspot.com/s/malware.html` (`threat_match` + `MALWARE` + attributed Google warning without linkifying the URL).
  - `failure-e2e/scanner.spec.ts` (isolated `playwright.failure.config.ts` with `SAFE_BROWSING_ENABLED=false` while retaining `SAFE_BROWSING_API_KEY`) verifies **disabled** Safe Browsing (`availability: "disabled"`, `status: "not_assessed"`, no Google lookup or warning).
  - `tests/assessment-outcomes.test.ts` and `tests/safe-browsing.test.ts` preserve automated coverage for missing credentials (`not_configured`), disabled configuration (`disabled`), missing consent (`not_checked`), `no_known_match`, prefix collisions, and `threat_match`.

## 4. Hydration Mismatch Investigation

- **Findings:** Repository search confirms zero occurrences of `fdprocessedid` or `suppressHydrationWarning` in source files. Clean Playwright Chromium sessions across `localhost`, `127.0.0.1`, and the active LAN IPv4 address (`192.168.0.5`) in both development (`npm run test:e2e`) and production (`npm run test:e2e:production`) recorded **zero `[fdprocessedid]` DOM attributes**, **zero `[data-issues-open]` Next.js dev issue indicators**, and **zero hydration console errors or warnings**.
- **Root cause & uncertainty:** `fdprocessedid` attributes are injected externally prior to React hydration by browser autofill/form extensions in the affected user browser profile rather than by application code. Because the user's normal browser profile extensions were not audited directly, the specific extension remains unconfirmed (`recorded uncertainty`). No `suppressHydrationWarning` or security relaxation was added.

## 5. Before-and-After Visual Evidence

- **Before fix:** [Pre-fix library assessment screenshot](../artifacts/assessment/pre-fix-assessment.png) — consented Gemini completed on the college library message, yet showed `? Insufficient evidence`, `No score available`, and `Google Safe Browsing: Availability: not configured`.
- **After fix:** [Post-fix library assessment screenshot](../artifacts/assessment/post-fix-assessment.png) — same message renders `Low detected risk — no scam indicators found`, `No numerical index assigned`, `Context review (AI inference, not independent verification)` quote, and `Google Safe Browsing: Availability: not checked`.

## 6. Verification Results (Phase 4.2 Final Gate)

| Check | Outcome | Exact Counts / Details |
| --- | --- | --- |
| `npm run lint` | Passed | 0 errors, 0 warnings |
| `npm run typecheck` | Passed | 0 TypeScript errors |
| `npm test` | Passed | **15 files / 314 passed / 0 failed / 0 skipped** (includes 18 tests in `tests/assessment-outcomes.test.ts` and 38 in `tests/ui-accessibility.test.tsx`) |
| `npm run build` | Passed | Production Next.js 16.5.0 build succeeded (`/`, `/_not-found`, `/api/analyze`, `/api/health`, `/api/scan`) |
| `npm run test:e2e` (dev, port 3000) | Passed | **10 passed / 0 failed / 0 skipped** (`localhost`, `127.0.0.1`, `192.168.0.5`, 4 modes, 5 examples, axe-core, zero `fdprocessedid` / hydration warnings) |
| `npm run test:e2e:production` (port 3002) | Passed | **10 passed / 0 failed / 0 skipped** |
| `npm run test:e2e:failures` (port 3003) | Passed | **3 passed / 0 failed / 0 skipped** (unconfigured Gemini, disabled Safe Browsing with key present, offline/reconnect retry) |
| `npm run test:live` (`RUN_LIVE_SMOKE=true`) | Passed | **1 file / 4 passed / 0 failed / 0 skipped** (live Gemini text + screenshot, live Safe Browsing `example.com` + synthetic malware hash) |
| `npm run test:e2e:live` (prod, port 3001) | Passed | **4 passed / 0 failed / 0 skipped** (bank statement, library notice, `"gpay tax smt"`, OTP phishing, consent off -> `no_known_match` -> `threat_match`, live screenshot) |
| `npm run test:e2e:live -- --development` (port 3000) | Passed | **4 passed / 0 failed / 0 skipped** (same live browser workflows against dev server with `.env.local` `SAFE_BROWSING_ENABLED=true`) |
| `node scripts/check-client-secrets.mjs` | Passed | 10 client JS assets checked / 2 configured secrets checked / **0 matches** |
| `npm audit` | Passed | **0 vulnerabilities** |
| `git diff --check` | Passed | Exit 0 (Git LF/CRLF notices only) |

## 7. Remaining Limitations

- Heuristic lexical rules, PII redaction before Gemini submission, and curated brand/shortener lists are bounded MVP aids with false positives and false negatives; no external website fetching, DNS/WHOIS lookup, or sender authentication is performed.
- `no_indicators` means no supported scam indicators were detected in reviewed content; it is not a safety guarantee, and `contextReview` remains labeled `ai_inference`.
- Safe Browsing v5 coverage here is configured strictly for non-commercial college MVP use under Google's terms; commercial deployment requires separate operator review/agreement.
- Rate/concurrency limits (`4` concurrent, `30/min`) and TTL caches are instance-local in memory with no database or distributed persistence.
- Small synthetic live checks verify integration and contract behavior rather than real-world fraud detection accuracy.
