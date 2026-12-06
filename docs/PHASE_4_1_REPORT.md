# Phase 4.1 - Critical Functional Regression Investigation and Fix

Date: 6 December 2026 (Asia/Calcutta). Repository: `hackathon-starter`, branch `main`, expected GitHub remote retained. Earlier uncommitted work was preserved. No MedLens modifications, new API/dependency, redesign, commit, push, deployment or Phase 5 work.

## 1. Reproduced failures

Applied the installed webapp-testing skill at `C:/Users/akava/OneDrive/Desktop/PROMPT_X_AIMERS/.agents/skills/webapp-testing/SKILL.md`: fresh browser reconnaissance after network idle, Python Playwright, console/network/server inspection, native interactions and screenshot review. Read the applicable repository `AGENTS.md`, installed Next guidance, Phase 4/API context and prior phase reports before corrections.

The owner clarified that the failure occurred at Next's **Network URL**, with typed payment-related content and synthetic examples, even with provider options selected. The correct repository already had a development server on port 3000 (PID 2104). An attempted dev startup identified that instance; the investigation reused it instead of replacing it with a differently configured test server.

Fresh Chromium sessions driven by Python Playwright reproduced these actual failures:

- At `http://192.168.0.5:3000/` and `http://127.0.0.1:3000/`, typing `Send your OTP immediately.` and clicking Analyze issued **no POST /api/scan**, rendered no assessment and displayed no app validation/error.
- Clicking Banking/KYC left the input empty. Other example interactions could not work because the page had no working React handlers; native form submission reloaded/collapsed its details section.
- Browser console reported repeated `/_next/hmr` WebSocket handshake failures. The existing server log explicitly reported **Blocked cross-origin request to Next.js dev resource /_next/hmr from "192.168.0.5"**, with instructions to configure `allowedDevOrigins`.
- At `http://localhost:3000/`, the same real form returned HTTP 200 and an assessment. However, after clicking Analyze, `scrollY` was **1044** and the assessment heading was at viewport **y = -858**: the successful result remained above the visible area.

[Actual pre-fix Network URL screenshot](../artifacts/phase41/network-before-fix.png). Diagnostic scripts were preserved in ignored `node_modules/.cache/phase41/`; the reproduction was not based on mocked responses.

## 2. Confirmed root causes

**Development-origin mismatch:** the installed Next.js 16.5 guard allows localhost, its initialized hostname and configured development origins. A normally started server advertised its concrete LAN address, but neither that address nor alternate loopback was explicitly configured. Their HMR WebSockets were rejected. In this installed development runtime the rendered page then had no functioning hydrated form/example interactions. The browser could display HTML and accept native typing while React handlers did not run.

Evidence: paired before/after browser behavior with unchanged scanner/API/provider implementations; the exact server warning; installed `node_modules/next/dist/server/lib/router-utils/block-cross-site-dev.js`; and installed `node_modules/next/dist/docs/app/api-reference/config/next-config-js/allowedDevOrigins.md`. Allowlisting the machine's exact addresses restored submissions and all examples at all three addresses. This was not caused by missing provider keys or an incompatible response schema.

**Feedback stayed offscreen:** the shell updated state after selecting an example, completing a scan or reporting an error without moving focus to that content. The form extends beyond one viewport. Desktop results begin above the submit button in the other column; mobile results appear below the form/guidance. The measured negative heading position reproduced this separate functional feedback problem. The layout did not need redesign.

| Pipeline boundary | Confirmed observation / post-fix verification |
| --- | --- |
| Input state and handlers | Broken origins accepted native typing but React example/submit handlers were inactive; fixed origins update the actual draft and populate the correct input |
| Analyze/validation | No scan request before hydration; afterward normal form validation/submission works, and errors receive focus |
| Consent/flags | Keys were not the boot cause; separate provider consent and sensitive-content review remain required, disabled reputation remains explicit |
| JSON/multipart | Actual message/URL/email JSON and screenshot/context multipart succeed without contract changes |
| POST/schema | Real HTTP 200 responses parse through the shared strict response schema at all three hosts in dev and production |
| Results | Actual nullable score, risk/evidence/provider limitations and registry recovery guidance render; completed assessment is focused/in viewport |
| Loading/cancellation/stale state | Existing protections retained; default browser cancellation/outage tests and unit/API tests pass |
| Environment | Correct repository, existing keys unchanged, reputation default off; live verification uses consent and isolated runtime flags |

## 3. Explanation of previous testing gaps

The Phase 4 completion claim overstated coverage of the owner's normal launch configuration. The earlier passes were real checks but covered different boundaries:

- RTL mounts React directly and mocks fetch. It starts with working handlers and cannot detect a Next boot/HMR failure.
- Direct API/adapter tests bypass browser hydration and native form behavior.
- The previous development E2E server used `--hostname 127.0.0.1` and was visited at that same address. That initialized hostname was allowed, unlike the owner's Network URL on a normally started server.
- Production live E2E used `next start` at loopback; production has no development HMR origin guard.
- `toBeVisible()` accepts DOM content outside the viewport. Follow-up locator clicks can also auto-scroll, hiding feedback-location defects.
- Only part of the example set had been exercised through real browser forms.

The new regression suite uses ordinary dev startup, visits localhost/alternate-loopback/LAN on the same server, monitors console/page/WebSocket/HTTP failures, and requires focus plus `toBeInViewport()` immediately after submission without a helper scroll. It exercises all five examples. No expected failure was redefined as a passing outcome.

## 4. Implemented fixes

1. Added `localDevOrigins()` in `lib/dev-origins.ts`. `next.config.ts` supplies its exact loopback and active local IPv4 addresses to Next's documented `allowedDevOrigins` option. Addresses are derived at startup, avoiding a hardcoded Wi-Fi IP. No wildcard or arbitrary remote origin is allowed.
2. Added post-commit focus requests in the shell: loaded example -> content/URL input; completed scan -> assessment; validation/network/server error -> visible error. Assessment headings/errors use `tabIndex=-1`, enabling programmatic focus without new normal Tab stops. Repeated identical examples/errors can request focus again.
3. Default Playwright now uses normal dev startup, with three browser workers to remain within the unchanged four-scan concurrency gate.
4. Added persistent host/viewport/example regressions, production parity, real missing-provider/offline-retry checks, and live development-network checks. Preserved screenshot evidence outside runner-cleaned output directories.

The existing server automatically reloaded the changed Next config, and fresh sessions at the owner's Network URL worked. Previously broken browser tabs should be hard-refreshed.

No detection scores/outcomes were hardcoded. API Host/Origin enforcement, CSP, reviewed consent, provider endpoints/keys, decoder limits, rate/concurrency gates, grounded evidence and curated reporting links were not relaxed. The allowlist affects only Next's development resources; tests verify unrelated/opaque origins still fail the installed Next guard.

## 5. Modified files

Created:

- `lib/dev-origins.ts`, `tests/dev-origins.test.ts`
- `e2e/scanner-regression.spec.ts`
- `playwright.production.config.ts`
- `playwright.failure.config.ts`, `failure-e2e/scanner.spec.ts`
- `playwright.live-development.config.ts`
- `docs/PHASE_4_1_REPORT.md`
- Eight actual screenshots in `artifacts/phase41/`

Modified:

- `next.config.ts`: exact local development origins.
- `components/workspace-shell.tsx`: post-render input/result/error focus.
- `components/scanner/scanner-input.tsx`, `scan-results.tsx`: focusable targets.
- `playwright.config.ts`: normal dev startup and bounded workers.
- `live-e2e/scanner.spec.ts`: screenshots/viewport checks and explicit development-disabled reputation behavior.
- `scripts/live-e2e.mjs`: optional `--development` configuration selection.
- `package.json`: production/failure E2E commands; no dependency changes.
- `README.md`, `docs/TESTING.md`, `docs/ARCHITECTURE.md`, `docs/SAFETY_AND_SECURITY.md`: launch/regression/verification documentation.

All earlier uncommitted files remain preserved. No `.env.local` or persistent key value was edited. Normal Next dev/build can regenerate its type references.

## 6. Regression tests and final checks

| Check | Actual final result |
| --- | --- |
| `npm run lint` | Passed, no lint errors/warnings |
| `npm run typecheck` | Passed |
| `npm test -- --reporter=dot` | **14 files /294 passed /0 failed /0 skipped**, 5.51 seconds |
| `npm run build` | Passed normally; no cache workaround needed this phase |
| `npm run test:e2e` | **10 passed /0 failed /0 skipped**, 17.3 seconds, real dev app including all three hosts |
| `npm run test:e2e:production` | **10 passed /0 failed /0 skipped**, 33.7 seconds, production app including all three hosts |
| `npm run test:e2e:failures` | **2 passed /0 failed /0 skipped**, 8.7 seconds, actual missing-provider and offline/retry behavior |
| Opted-in `npm run test:e2e:live -- --development` | **3 passed /0 failed /0 skipped**, 14.3 seconds: 2 real Gemini workflows + 1 disabled-reputation feedback check |
| Opted-in `npm run test:e2e:live` | **3 passed /0 failed /0 skipped**, 14.1 seconds, actual production Google text/reputation/image workflows |
| Opted-in `npm run test:live` | **4 passed /0 failed /0 skipped**, 4.23 seconds, retained actual-provider suite |
| `node scripts/check-client-secrets.mjs` | **10 client JS assets /2 configured provider secrets /0 matching files** |
| `npm audit --json` | **0 vulnerabilities** |
| `git diff --check` | Passed; Git LF/CRLF notices only |

`tests/dev-origins.test.ts` invokes the installed Next origin gate, admitting this machine's exact origins and rejecting unrelated/opaque origins. The new browser regression suite performs actual typing/clicks, schema validation and viewport/focus assertions; no direct component-handler calls or fabricated responses. Existing two API-mocked outage/cancellation tests remain explicitly mocked and are supplemented by real unavailable-provider/offline-retry tests.

The initial Python Playwright launcher could not find its own browser revision. The investigation then reused the already installed Node Playwright Chromium executable via Python's `executable_path`, without installing/changing dependencies. That tooling failure was not counted as an app pass. All final required checks above completed; none were skipped.

## 7. Actual browser verification evidence

| Scenario | Development | Production |
| --- | --- | --- |
| Manually entered OTP phishing | Actual HTTP 200, backend risk/evidence, visible focused result | Same real form/API behavior |
| Legitimate message | Completed nullable-score/insufficient-evidence result | Same behavior |
| Fake job/advance fee | Supported findings and recovery guidance | Same behavior |
| Owner-like `gpay tax smt` | Actual insufficient-evidence result, not silence or invented score | Same behavior |
| Website URL | Correct request/assessment, no destination navigation | Same behavior |
| Suspicious email | Actual body/sender request and assessment | Same behavior |
| Synthetic screenshot/context, local-only | Valid multipart; context assessed, image interpretation explicitly unavailable | Same behavior |
| All five examples | Correct field populated/focused, then real Analyze result | Same behavior |
| Local-only operation | Provider options off; returned checks not assessed | Same behavior |
| Missing reviewed consent | Visible focused error, zero API calls; local-only retry works | Same behavior |
| Clear/reset and subsequent scan | Clears data/consent and new scan succeeds | Same behavior |
| Missing Gemini key | Not induced in owner's runtime | Isolated subprocess: explicit unconfigured status plus genuine local result |
| Offline/reconnect | Retained repeatable mocked coverage | Actual offline browser error, then real online retry succeeds |

Reviewed actual screenshots:

- [Before fix: inert Network URL](../artifacts/phase41/network-before-fix.png)
- [Network URL manual phishing result](../artifacts/phase41/network-manual-result.png)
- [Network URL job example result](../artifacts/phase41/network-job-example.png)
- [Production Network URL result](../artifacts/phase41/production-network-result.png)
- [Development Network URL live Gemini text](../artifacts/phase41/development-live-text.png)
- [Production live screenshot transcription/provenance](../artifacts/phase41/production-live-screenshot.png)
- [Actual production Google threat warning](../artifacts/phase41/production-google-warning.png)
- [Actual offline-error recovery result](../artifacts/phase41/network-error-recovery.png)

Additional per-case screenshots/attachments for every example/mode are in ignored `test-results/`. Artifacts contain only synthetic content and public status notices, no secrets. Watched post-fix journeys had no application/page errors or failing HMR connections. Initial incidental favicon/resource 404 output was distinguished from the repeated HMR failure.

## 8. Live integration results

**Development Network URL:** real consented Gemini text returned validated grounded AI evidence and Gemini completed. A real generated screenshot returned interpreted/transcribed image evidence and visible unverified AI provenance. These used the actual browser form/API, not direct adapter substitutes.

Safe Browsing remained **disabled in the owner's persistent development configuration**. Its consented URL workflow returned explicit disabled/not-assessed feedback and no Google warning. This check is not claimed as a successful external reputation lookup.

**Production live runtime:** isolated `next start` enabled reputation only in its subprocess. Google's official synthetic malware string returned a real MALWARE hash match and the UI displayed qualified attribution/learn-more warnings. The target was never opened or fetched. Real Gemini text/image workflows also passed.

**Actual failure/recovery:** a separate production subprocess used an empty Gemini key and disabled reputation, leaving persistent keys untouched. Consented Gemini returned explicit unconfigured detail while local risk/evidence remained available. A browser-offline test produced a real fetch error, then a real successful retry after reconnecting. These failure tests do not mock route responses.

Live opt-in flags were removed from each verification command's environment afterward. No third-party retention or financial-recovery guarantee is made.

## 9. Remaining limitations

- Examples populate the scanner; the user still selects Analyze. No provider request runs automatically.
- Short unclear text such as `gpay tax smt` can correctly yield insufficient evidence/no score. It is not a safety verdict.
- Gemini requires its checkbox plus reviewed non-sensitive-content confirmation. Content/example changes revoke that review. Checkboxes grant consent; keys remain server-side.
- Screenshot mode requires an actual image; optional context alone does not replace the required upload. Local-only pixels are not interpreted.
- Safe Browsing remains default-off; browser consent cannot override the server flag. Existing non-commercial enablement instructions still apply.
- Local addresses are derived at server startup; restart after DHCP/network changes. Remote tunnel/custom DNS hosts are not automatically trusted; no wildcard permission was added.
- Provider outages, heuristic limits, unverified screenshot transcription and earlier production/accessibility/security limitations remain. Synthetic live checks establish integration, not general accuracy or uptime.
- Repeatable E2E retains two labelled mocked cases. Real missing-provider and network recovery are separately verified. Large immediate reruns against the same dev server must respect the unchanged minute-rate gate.
- No external CodeRabbit review or complete WCAG/penetration-test certification is claimed.

## 10. Functional MVP readiness verdict

**The reproduced Network-URL interaction failure and offscreen-feedback defect are fixed.** Real typing, clicks, HTTP responses, browser/server debugging and preserved screenshots now demonstrate the requested workflows in dev and production across localhost, 127.0.0.1 and the current LAN address.

Owner reproduction steps:

1. Keep/start `npm run dev` from `hackathon-starter`.
2. Open `http://192.168.0.5:3000/` (current Network URL) or `http://localhost:3000/`, then **Ctrl+Shift+R** to replace the old broken session.
3. Type `Send your OTP immediately.` and select **Analyze** with external options off. The assessment comes into view.
4. Expand **Try a synthetic example**, select one, review its populated input, then select **Analyze**.
5. For Gemini, review/remove sensitive content and select **Use Gemini** plus **I reviewed the content**, then Analyze. Existing server credentials are used; no key needs to be pasted into the browser.

The existing development server was left available. Isolated production verification servers shut down after their runs. No commit, push, deployment, redesign or Phase 5 work was performed.
