# Deployment guide

Target: **Vercel, Next.js, Node 24.x**. These are operator instructions, not a deployment record. Phase 10.2 verification and final package details are recorded in [the final report](PHASE_10_2_FINAL_VERIFICATION_REPORT.md); owner-account configuration and actual deployment are still separate.

## Source and runtime

Use a complete reviewed working-tree revision including untracked implementation files. Do not use `git archive HEAD` against the current incomplete commit. The old `artifacts/phase9/ai-scam-shield-source.zip` is historical/stale and excluded from future Git additions; do not upload it as the final revision.

Required build inputs include `app/`, `components/`, `lib/`, `public/fonts/` and license, Next/TypeScript/PostCSS configs, package manifests, and `benchmark/results/public.json`. Commit all benchmark source/policy/dataset/manifest/six result files for reproducibility. Exclude private env files, `.git`, dependencies, `.next`, test recordings, local caches/logs and redundant archives from the release package. Keep approved synthetic README screenshots and useful historical evidence in the repository.

`package.json` and its lockfile constrain Node **24.x**. A static-only export is insufficient: `/api/scan`, `/api/analyze` and `/api/health` need Node; Sharp is a native Node dependency. `/benchmark` is prerendered from the artifact at build time. No database or writable persistent filesystem is required. Process-local cache, rate and live-readiness state reset across instances/cold starts.

## Local preparation for Phase 10.2

```powershell
node --version
npm ci
npm run lint
npm run typecheck
npm test
python scripts/verify-benchmark-results.py
npm run build
npm run start
```

These gates and the associated browser/privacy/security checks were exercised in Phase 10.2; rerun relevant gates after later changes. See [testing](TESTING.md). Preserve credentials already stored in ignored local env; never copy those files to a release package.

## Vercel project settings

1. Import the complete submitted source. Choose **Next.js**. Root Directory is the directory containing `package.json`: `hackathon-starter` if the enclosing workspace is imported, or `.` if this application's root is imported directly.
2. Set Node **24.x**, Install Command `npm ci`, Build Command `npm run build`; retain framework-default output settings. Do not configure `out/` or a static export. See [Vercel Node selection](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
3. Start with a protected **Preview** and no keys. `SAFE_BROWSING_ENABLED=false`; test opt-in flags unset/false. Verify zero-key operation first.
4. Add `GEMINI_API_KEY` and optional `GEMINI_MODEL=gemini-3.5-flash-lite` as unprefixed server-only secrets in intended Preview/Production scopes. Separately configure `SAFE_BROWSING_API_KEY`; enable Safe Browsing only after non-commercial terms/disclosure review. Never expose a secret through `NEXT_PUBLIC_`. Environment changes apply to a new deployment: [environment docs](https://vercel.com/docs/environment-variables).
5. Before paid checks are reachable publicly, configure and verify affordable Google project request/token quotas, applicable spend caps, billing alerts and a shutdown procedure. Confirm deployment protection/edge rate rules protect `/api/scan` across instances. A client checkbox or instance-local limiter is not an abuse barrier, and an alert alone is not assumed to stop billing. See [Gemini quotas](https://ai.google.dev/gemini-api/docs/rate-limits) and [Google spend controls](https://blog.google/innovation-and-ai/technology/developers-tools/more-control-over-gemini-api-costs/). Do not change or increase owner quotas automatically.
6. Deploy only with the owner's later authorization. Inspect build/runtime logs and native Sharp compatibility. Confirm scanner and benchmark render; the dashboard must show the snapshot documented in [benchmark](BENCHMARK.md). Missing artifacts should render unavailable, not substitute data.

## Runtime/security validation after separate deployment authorization

`/api/scan` declares a 30-second function budget. The 3 MiB +64 KiB request cap is below Vercel's documented default 4.5 MB function request limit; upstream limits and native queues still matter. See [function limits](https://vercel.com/docs/functions/limitations) and [duration](https://vercel.com/docs/functions/configuring-functions/duration).

Check real HTTPS/platform headers, no-store API responses, CSP, cross-origin rejection, oversized uploads, explicit provider consent, local fallback, 429 handling and readable failure states. `/api/health` is not a live Google probe. Verify all four modes and keyboard/mobile flows on Preview. A bounded live smoke, if separately authorized and capacity exists, must stop on quota/access/service failures without repeated retries. Do not run the comparative live benchmark during deployment checks.

Known gates: global abuse/cost controls have not been verified in an owner account; live availability is not guaranteed; no actual Vercel/Linux deployment was performed in this phase. A protected zero-key demo is the available alternative until those gates are satisfied.

## Verified deployment modes and Hobby settings

| Mode | Environment and platform requirements | Verification verdict |
| --- | --- | --- |
| Public zero-key | Node 24.x; both keys unset; Safe Browsing false; test flags false/unset; framework-default build/output | READY for the bounded non-commercial MVP source; actual Vercel Preview/HTTPS/native-module behavior remains an operator check |
| Controlled live-provider judging | Existing server keys/model, reviewed Safe Browsing enablement, per-scan consent; Vercel Authentication/controlled judge access; conservative operator pacing and quotas | READY for controlled demonstration after owner confirms account/protection settings; four local live adapter cases passed |
| Unrestricted public live credentials | Verified edge/global abuse limits, project quotas and access/cost containment required | NEEDS IMPROVEMENT; not approved by process-local limiting |
| Public paid provider credentials | All unrestricted-live controls plus owner-approved enforceable spend controls and monitoring | BLOCKED pending verified controls and owner approval |

The current [Hobby documentation](https://vercel.com/docs/plans/hobby) lists Vercel Authentication for preview/production protection and limited WAF rules; those available features were not configured or verified in an owner account. Fluid Compute documentation lists Hobby duration up to 300 seconds and 2 GB/1 vCPU; the app retains its stricter 30-second route budget. Use the actual project settings as authority and retain the 3 MiB upload cap below the default 4.5 MB body boundary.

[Hobby terms](https://vercel.com/legal/terms) restrict personal/non-commercial use and describe content/model-training provisions with account opt-out settings. The owner should review hosting data handling and relevant opt-out controls for this sensitive-content application; no non-retention promise or account change is made here. Google Safe Browsing usage restrictions apply independently. All adversarial/rate probes in Phase 10.2 targeted localhost, not Vercel or external destinations.
