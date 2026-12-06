# Testing and verification

## Evidence status

Phase 9 recorded **382 unit/API/UI tests and 37 non-live browser checks passing**, production and clean builds passing, no configured-key client matches and zero reported dependency vulnerabilities. Its bounded live smoke recorded **1 pass /1 failure /2 skipped**: clean Safe Browsing passed; Gemini returned HTTP 503. Those are historical results. Later benchmark completion is separate saved evidence. **Phase 10.1 does not establish a fresh full-suite, vulnerability or live-provider pass.** See [refinement report](PHASE_10_1_FINAL_REFINEMENT_REPORT.md) for only the focused checks actually run.

## Current Phase 10.2 evidence

The final verified source passes **386 tests in 20 Vitest files, 36 Playwright cases and 4 paced live adapter cases**. The additional native local-browser matrix covers 25 scenarios and 17 boundary probes; its educational quotation remains a documented false positive, and Hindi/Telugu examples demonstrate local-rule coverage limits. The new CLI regression uses a stub provider and retains real 6.667-second initial pacing; its 20-second integration-test budget is distinct from unchanged existing browser timeouts. [Final verification report](PHASE_10_2_FINAL_VERIFICATION_REPORT.md) records failures before correction and packaging/deployment conditions.

## Local and mocked checks

```powershell
npm run lint
npm run typecheck
npm test
python scripts/verify-benchmark-results.py
```

Vitest includes `tests/**/*.test.ts(x)` and excludes `live/`. It covers rules, scoring, source spans, consent, screenshot boundaries, body limits, Google adapter failure/transport behavior, caches/hashes, API routes, UI states and four differentiators. Injected clocks/transports keep tests independent of keys and current Google availability. Mock results never count as live evidence. jsdom axe cannot evaluate real canvas/contrast fully; browser axe is the relevant contrast check.

For a focused change, use `npx vitest run tests/analyze-route.test.ts` or another named test file. Do not add those counts again to the full suite. The independent Python verifier reads saved JSON/CSV/policy/manifest only and warns about the documented retry-policy deviation; it does not run a detector, rewrite timestamps or use Google.

## Browser suites

Prerequisite: `npx playwright install chromium`. Run heavy suites sequentially; simultaneous builds/browser/axe jobs caused historical 30-second timeouts. Preserve assertions and security limits; do not reinterpret timeouts or instance 429s as successes.

| Command | Scope and environment |
| --- | --- |
| `npm run test:e2e -- --workers=1` | Dev port 3000: actual four-mode requests, all examples, loopback/current LAN origins, keyboard/mobile/axe, plus labelled partial/error/cancel fixtures |
| `npm run build` then `npm run test:e2e:production` | Production port 3002, same ten actual/fixture journeys |
| `npm run test:e2e:failures` | Port 3003: subprocess missing Gemini key, disabled reputation, real offline/reconnect; does not edit persistent env |
| `npx playwright test --config playwright.scam-dna.config.ts` | Port 3004: actual DNA, trust checklist/reset and progression states |
| `npx playwright test --config playwright.benchmark.config.ts` | Port 3006: saved data, keyboard disclosure values, matrices/mobile/axe, no provider POST |
| `npx playwright test --config playwright.design.config.ts` | Port 3008: 1920/1440/768/390 layouts, states, focus and reduced motion |

Tests use actual local rules or explicitly controlled fixtures with external consent off. The screenshot case validates real image decode/context handling; default tests do not claim successful real Google image interpretation. Configs manage isolated production servers; do not terminate an unrelated developer server. Reusing an already running dev instance may require waiting for its existing 30/minute window after a large suite.

Historical Python browser scripts remain in `scripts/` because prior reports reference their evidence. They use documented local ports and require Python Playwright (`python -m pip install playwright`). They are not all invoked by npm scripts and should not be mistaken for portable one-command release gates. Phase 9's native four-width confirmation used `check-phase8-browser.py` with port/output substitutions; preserve that context rather than silently claiming its name refers to a new suite.

## Explicit live checks — separate authorization and capacity

The server-only credentials must be configured. Review Google terms and remove sensitive content. `RUN_LIVE_SMOKE=true` authorizes the four adapter smoke cases; the example.com/threat checks use only hashes and never visit those sites. The isolated Safe Browsing smoke overrides enablement in memory only. An unfiltered smoke can make more than two provider requests.

For a deliberately bounded two-request check in a later authorized phase:

```powershell
$env:RUN_LIVE_SMOKE = 'true'
try {
  npm run test:live -- -t 'synthetic non-sensitive text only|reserved example.com hashes only'
} finally {
  Remove-Item Env:RUN_LIVE_SMOKE -ErrorAction SilentlyContinue
}
```

Use `npm run test:e2e:live` only with separately explicit `RUN_LIVE_E2E=true`, both keys, reviewed Safe Browsing enablement/consent and quota. `-- --development` selects the existing dev runtime; the production live config uses port 3001. These suites consume real capacity. Do not repeatedly retry quota/access/unavailability failures or relax success assertions to accept unavailable responses. A configuration/health response is not a successful live integration.

## Security and artifact checks for Phase 10.2

After a production build, `node scripts/check-client-secrets.mjs` checks client JS/maps against privately loaded configured keys; `node scripts/check-benchmark-secrets.mjs` checks saved result/log artifacts. Outputs are counts only. A zero-match result covers those configured values, not all possible unknown/encoded secrets. Review current files, reachable Git history and decompressed release members with a pattern-aware scanner without printing values. Verify all private `.env*` variants remain excluded and `.env.example` remains included.

Run `npm audit`, review dependency/lock consistency, actual production headers, cross-origin/media/size gates, request/provider deadlines and direct API cost exposure. Serverless quota/edge controls require account-specific verification; a local test cannot prove them.

<a id="phase-102-checklist-pending-not-executed-here"></a>

## Phase 10.2 checklist and remaining external gates

- [ ] Freeze a complete source snapshot including required untracked implementation; preserve private env separately and unchanged.
- [x] Fresh Node 24.x install with lockfile; lint, typecheck, full unit/API/UI suite and production build; record new counts rather than assuming the historical 382.
- [x] Run dev, production, failure, feature, benchmark and design browser suites sequentially; keyboard/contrast/mobile/reduced-motion and real upload/reset checks.
- [ ] Verify current benchmark shape, strict schema, all frozen hashes, JSON/CSV/public/summary/paired arithmetic, category/latency details and attempts. Confirm no measurement/dataset/policy drift and display the retry caveat.
- [x] Inspect real UI/status/consent/recovery states; distinguish mocks, unperformed checks, unavailable providers and successful live outcomes.
- [ ] Review active dependencies with npm audit, client/current/history/artifact secret checks, ignore rules, links/images, source completeness and production headers. Do not print keys.
- [x] Test reliability/security boundaries at appropriate scope: empty/oversized/malformed input, corrupted images, 429/503, no key, disabled/no consent, timeout, invalid output, grounding, SSRF/XSS boundaries and stale/cancelled responses.
- [ ] If authorized and capacity permits, run only a bounded synthetic live smoke; record failed/skipped cases, stop on quota/access/outage, and verify local fallback. Do not run a new live benchmark.
- [ ] Verify Linux/Vercel build compatibility and operator access/quota/spend controls before any later authorized deployment; do not claim those were configured locally.
- [ ] Regenerate the final sanitized archive **after verification**. Include current source, docs, required benchmark artifacts, fonts/license and selected synthetic screenshots; exclude private env, Git internals, dependencies, build/test caches, local diagnostics and prior archives. Scan decompressed members and recheck README links in the extracted package.
- [ ] Obtain owner decisions on application licensing and public paid-launch controls. Stage/commit/push/deploy only under separate explicit authorization.
