# Known limitations and future scope

These are current product boundaries, not a list of features implemented by this refinement.

| Area | Boundary and implication |
| --- | --- |
| Detection | English lexical rules, limited negation/context handling and curated brand/shortener lists can miss scams or flag legitimate quotes. Sender labels and email identity are unauthenticated |
| Score | A heuristic indicator index with correlation groups and caps, not a fraud probability or safety guarantee. No findings may remain insufficient evidence |
| Context review | Gemini's grounded quotation proves quoted text exists, not that its interpretation is correct. A non-numeric no-indicator outcome is not authenticated safety |
| Screenshots | Decode/re-encode strips metadata, not visible sensitive information. Pixel interpretation requires consented Gemini and remains uncertain; no independent OCR/image authenticity check |
| Websites | No page fetching, live DNS, redirect following, domain-age lookup or authenticity check. Reputation no-match is not safety |
| DNA | Evidence-derived categories, not psychological diagnosis, intensity or confidence measurement |
| Trust checklist | Ephemeral answers guide independent verification; completion does not reduce risk, verify identity or prove safety |
| Conversation timeline | Bounded supported transcript formats and original turn-contained evidence. No invented labels/checkpoints for unsupported turns. The exact final confidentiality paraphrase in the judge scenario is a known local-rule miss |
| Privacy | Text masking is heuristic/incomplete; screenshots are not visually redacted. Content reaches the app server even in local-only mode, and Google terms apply after external consent |
| Reliability | Missing keys, 429/503 and timeout can disable Google checks. Browser cancellation cannot guarantee stopping accepted server/provider work. Serverless queues may exceed route duration |
| Abuse/cost | Four concurrent/30 starts per minute is per process only. No authentication or distributed limiter is implemented. Public paid deployment needs independently verified operator controls |
| Browser security | Inert text/curated links and fixed Google endpoints constrain exposure, but CSP still permits inline/eval scripts/styles. No penetration-test certification |
| Benchmark | Project-authored synthetic labels, partial provider completion, no independent holdout/significance study, shared-call timing and a documented retry-policy deviation. No real-world accuracy claim |
| Accessibility | Semantic controls and historical Chromium axe/keyboard/mobile evidence, not full WCAG certification, comprehensive screen-reader testing or a multi-browser/device matrix |
| Recovery | Curated prevention/recovery resources do not submit reports, contact institutions, freeze accounts or recover funds automatically |

Current measurements and retry caveat: [benchmark](BENCHMARK.md). Verification boundaries: [testing](TESTING.md). Deployment/account obligations: [deployment](DEPLOYMENT.md). Historical evidence: [documentation index](README.md).

## Future-only possibilities

Expanded independently labelled multilingual/real-world evaluation, distributed abuse controls, broader assistive-device coverage and optional n8n workflow automation may be considered later. None is delivered here. Authentication, storage, autonomous actions, new external APIs and new differentiators remain outside this refinement. Application licensing also requires an explicit owner decision; the bundled font's license is separate.
