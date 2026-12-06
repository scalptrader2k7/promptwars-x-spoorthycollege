# Security and privacy

## Trust and storage boundaries

Browser inputs, image pixels, email sender claims, URLs and model output are untrusted. No submitted website is fetched, executed, rendered, resolved via DNS/WHOIS or crawled. The only external destinations are fixed Gemini and Safe Browsing Google API hosts. Google credentials use server-only modules; Safe Browsing puts its key in a header, never its URL. SDK errors and response payloads are not logged or echoed. Public errors use bounded static messages.

There is no database, persistent history, screenshot file write, reporting submission or analytics capture. Image buffers and scan data live only in request/process memory and returned JSON. Native image-operation caching is disabled. JavaScript/native runtimes cannot guarantee immediate memory erasure. Hash caching is ephemeral, bounded and contains derived prefixes plus Google threat records, never plaintext URLs or messages. It does not survive process termination.

Existing security headers remain, with browser connections restricted to self. Inherited script CSP `unsafe-inline`/`unsafe-eval` allowances remain a production-hardening limitation. React text rendering and existing accessible components were preserved. The Phase 4 scanner renders all submitted/model content as inert text and never navigates to suspicious links.

## Consent, redaction and Google data use

Before external submission, clients must display the versioned `GET /api/scan` disclosure and obtain per-service consent. Gemini also requires confirmation that the user reviewed the content and removed sensitive/personal information. No consent defaults to external processing. The older `/api/analyze` route is now local-only, closing the alternate unconsented path.

Text masking preserves UTF-16 offsets while replacing common email addresses, long digit sequences, labelled passwords/OTP/PIN/secrets and known sensitive URL-query values. It is a heuristic, not comprehensive PII detection; names, paraphrases, encoded values and other sensitive content may remain. Screenshot re-encoding strips metadata but does not obscure visible details. Users must review images before opting in. No provider receives raw image metadata from this boundary.

[Gemini API data-use terms](https://ai.google.dev/gemini-api/terms) were checked on 6 December 2026. Unpaid submissions/responses may be used for improvement and human review, and sensitive/personal/confidential data must not be submitted. Paid service treatment differs and includes limited abuse-monitoring retention. Account tier/region obligations must be reviewed by the operator; this application does not claim that Google never retains submissions. No files, stateful Interactions, grounding tools or autonomous actions are used.

## Request and resource controls

- Incoming JSON/multipart streams are measured before further buffering/processing; Content-Length cannot bypass actual byte accounting. JSON <=64 KiB; multipart <=3 MiB +64 KiB; body deadline 5 seconds. The generic legacy JSON guard now shares this streaming implementation.
- Same-origin checks reject conflicting Origin and cross-site fetch metadata. Incoming compression, unsupported media, duplicate/unknown fields and malformed schemas are rejected without input echo.
- PNG/JPEG/WebP only, actual signature/decoder agreement, <=3 MiB, <=4096 per side and <=12 million pixels. Full decode/re-encode rejects damaged pixel data, removes metadata, bounds output and rejects multi-frame files. Sharp's native 3-second processing timeout excludes time waiting for a worker; instance concurrency and deployment duration provide additional bounds.
- Interactive provider calls have deadlines, bounded output/schema sizes, no automatic retries and no user-controlled endpoints. Gemini tools are disabled; system instructions explicitly treat supplied content/pixels as data. Prompt-injection resistance is layered validation and grounding, not a claim that prompting alone makes model output trustworthy.
- The instance-wide scanner gate allows four concurrent scans and 30 admissions per minute; it stores no IPs or content. It is not distributed protection, authentication or a global quota. A Vercel/WAF-level limit, spending/quota controls and production CSP review remain deployment prerequisites. Attackers can exhaust an instance's shared allowance. No deployment was performed.

## Evidence and reputation

AI text spans must match original AND redacted submitted source. An incorrect model count can only be re-anchored to a literal, unique source quotation; ambiguous or unsupported findings remain rejected. Local schema/string/array/offset bounds remain mandatory even when the provider's transport schema omits incompatible nested constraints. Image observations have null source offsets; all image transcription and candidates remain unverified AI inference. Deterministic rules are never run over transcription as if it were original text. The model cannot set final numerical risk or invent official reporting destinations.

Safe Browsing v5 sends four-byte prefixes for locally canonicalized URL expressions. Hashes are not anonymous and can leak information through guessing, so consent still applies. Userinfo-bearing URLs, recognized sensitive queries and local/private destinations are skipped. This filtering cannot identify every sensitive URL; no full URL fallback is used.

Only exact full SHA256 matches with recognized threat types and enforceable attributes can create reputation evidence. Prefix collisions, unknown attributes/types, CANARY and FRAME_ONLY do not create top-level warnings. Positive and negative caches honor service-specific TTLs capped at 30 minutes. Freshness is checked again after concurrent/dependent work and before returning notices. Frontends must remove/recheck expired warnings rather than persisting an old result.

Safe Browsing remains disabled by default. The operator must establish non-commercial use and client display of the advance disclosure plus Google warning/attribution/learn-more fields before setting `SAFE_BROWSING_ENABLED=true`; the Phase 4 frontend now implements these client controls. A current disclosure-version consent is required per scan. Local/AI warnings never inherit Google attribution. Service terms and required notices are documented at [Safe Browsing terms](https://developers.google.com/safe-browsing/terms) and [usage guidance](https://developers.google.com/safe-browsing/v4/usage-limits). No-match never means safe.

## Recovery and official destinations

The existing `lib/scam/guidance.ts` registry remains the only reporting-link source. Received suspicious communications use Sanchar Saathi/Chakshu or I4C suspect reporting; financial-loss guidance directs users to their bank/payment provider, 1930 and cybercrime.gov.in. No report is sent automatically, and recovery is never guaranteed. Official source references remain in the historical Phase 2 report; no AI-created reporting URLs are accepted.

## Verification limits

Mocked tests cover malformed/blocked/unavailable providers, consent, source checks, collision/freshness behavior, image/stream limits and no-secret error responses. Phase 3.2's actual application-level live tests now verify both adapters with synthetic inputs; the earlier Phase 3 failures remain documented. Do not treat these small checks as production security or detection-accuracy proof. Health reports configuration separately from instance-local live proof and does not perform paid probes. See `PHASE_3_2_REPORT.md` for current results, protobuf parsing limits and remaining obligations.

## Phase 4 frontend controls

The real scanner replaces the generic demo. Its shared versioned disclosure is visible before opt-in; external options begin unchecked. Gemini additionally requires reviewed non-sensitive content; edits revoke that confirmation. Local-only means analysis on this app's server, not an offline browser engine. No external provider receives submitted content without its existing server-enforced consent. Screenshot previews are local blob URLs, revoked on removal/replacement/unmount; pixels are sent only to this app and optionally Gemini after consent. No localStorage, sessionStorage, IndexedDB or persistence is added.

All suspect/model text, filenames, URLs and transcriptions use React text nodes. No HTML injection, linkification, iframe, website fetch/navigation or arbitrary provider-created links are used. Official recovery destinations resolve through `getOfficialResource`. Provider learn-more destinations have a fixed allowlist. The UI preserves AI provenance, null scores, partial results and explicit failed/unrequested checks. Response validation uses the same strict backend schema, with a 1 MiB streamed response cap and 35-second fetch deadline. Edits/cancellation invalidate request identities; late responses cannot restore cleared data. Server work already started may continue after a browser abort.

Safe Browsing release controls were implemented and verified in Phase 4: pre-use non-commercial/hash-prefix/privacy/error warnings, per-service consent, qualified per-site warnings with linked Google attribution and all curated educational links, no-match caveats and expired-assessment removal. Terms checked 6 December 2026: https://developers.google.com/safe-browsing/terms and its linked user-warning guidance https://developers.google.com/safe-browsing/v4/usage-limits . The current terms link to that v4 warning guidance; the transport remains v5 hashes.search, not SearchUrls. No raw URL fallback is introduced. Default remains disabled; enable only with `SAFE_BROWSING_ENABLED=true`, a server-only key and non-commercial intended use. Live browser verification enables the flag only in the isolated non-commercial test server, without editing keys or persistent runtime settings.

Browser verification caught Next.js loopback URL normalization. Origin is checked against the validated actual HTTP Host when supplied, otherwise Request.url. Forwarded-host headers cannot override this; explicit cross-site metadata is still rejected. This is HTTP origin validation, not authentication or protection against direct API clients. Existing instance gates/headers/CSP remain intact. No claim of complete WCAG, penetration-test or production security certification is made.

## Phase 4.1 origin-boundary regression

The new allowlist covers only exact machine loopback/active IPv4 addresses for Next development resources. It does not add wildcard origins, trust arbitrary remote hosts, relax CSP, change provider consent or alter `/api/scan` Host/Origin validation. Tests invoke the installed Next guard and verify unrelated and opaque origins remain rejected. Restart after DHCP/interface changes; remote tunnels/custom DNS names are not automatically trusted. Isolated live/failure test subprocesses do not overwrite persistent keys. Preserved screenshots contain only synthetic data/public notices.

## Assessment UAT correction

A no-indicator text/email outcome remains non-numeric and requires a validated explicit contextual review, not merely empty findings or successful transport. Review quotations must match original and same-length-masked text and retain AI provenance. Dropped/ungrounded risk findings invalidate a reassuring context outcome; supported risk findings always retain their original deterministic contribution. No score weights/caps or consent/Google notices were weakened. Safe Browsing remains disabled by default in unconfigured installations (`.env.example` sets `SAFE_BROWSING_ENABLED=false`) and is enabled in the local `.env.local` non-commercial runtime only after verifying the required advance disclosures, per-scan opt-in, Google warning/attribution/learn-more links, and TTL expiry controls; absence of consent remains labelled `not_checked`, and `SAFE_BROWSING_ENABLED=false` remains labelled `disabled`.

The observed development issue log concerned hydration mismatches on `fdprocessedid` attributes. These attributes are absent from repository source and clean-browser sessions, consistent with an external browser extension/form tool modifying DOM before hydration. No `suppressHydrationWarning`, hidden dev indicator or removal of security controls was added. Confirm the affected profile in a private/extensions-disabled window; the exact extension has not been identified.

## Repository and release boundaries

All private `.env*` variants are ignored; `.env.example` is the explicit included exception and uses blank secret placeholders. Keep existing ignored credentials unchanged. Local design diagnostics and release zip files are excluded from future Git additions; canonical design tokens/surface briefs, selected synthetic screenshots, historical reports and frozen benchmark artifacts remain eligible. Ignore rules do not remove an already tracked file: final review must inspect the eventual index/history explicitly.

The legacy local `/api/analyze` response now receives strict output validation and a sanitized no-store JSON 500 on internal failure. This changes neither consent nor paid scanner eligibility. The independent benchmark verifier now checks provenance hashes, the public mirror and paired/attempt accounting; it reports, rather than hides, the later retry-policy deviation. Benchmark CLI retries are distinct from interactive provider behavior.

Current operational limits and required controls are in [deployment](DEPLOYMENT.md), [Google services](GOOGLE_SERVICES.md) and [known limitations](LIMITATIONS.md). Phase 9's secret/vulnerability checks are historical; Phase 10.1 performs only focused checks and does not claim a new security certification. Comprehensive current/history/client/package scans and dependency audit belong to Phase 10.2. No credentials were exposed, removed or rotated.
