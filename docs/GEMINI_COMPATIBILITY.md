# Gemini compatibility verification — historical snapshots and Phase 3.2 update

> Historical investigation log. For current SDK/model configuration, consent, privacy, failure behavior and availability boundaries, use [Google Services integration](GOOGLE_SERVICES.md). Node is now constrained to 24.x; earlier model/runtime decisions below are retained as evidence, not current setup instructions.

## Evidence and decision

- `npm view @google/genai version dist-tags engines --json` returned stable/latest **3.7.0**, prerelease tag `2.9.0-rc.0`, and Node **>=22.0.0**. The inherited package range was `^1.0.0`, resolving to **1.52.0**. Pin the stable **3.7.0** and declare Node >=22.
- The configured Gemini documentation MCP was used (`gemini_search_docs`, `gemini_get_doc`), selecting JavaScript SDK documentation and official samples. Local skill model/version claims were not treated as authority.
- MCP release notes, chunk `gemini-api-guides/changelog.md#release-notes/september-2-2026-id09-02-2026`, describe `gemini-3.8-flash` as GA. The [official model page](https://aistudio.google.com/docs/models/gemini-3.8-flash) lists text/image inputs and structured outputs. This configurable Flash-class model is the new default. It is chosen for documented Flash latency/cost positioning and multimodal support, not measured app latency or a fabricated price estimate. Actual cost and quota depend on account/tier; consult [official pricing](https://ai.google.dev/gemini-api/docs/pricing/).
- The SDK documentation chunk `javascript-sdk/codegen_instructions.md#gemini-api-coding-guidelines-javascripttypescript/advanced-capabilities/structured-outputs-json-schema` confirms `GoogleGenAI`, `client.models.generateContent`, `config.responseMimeType`, `config.responseJsonSchema`, and `response.text`.
- Official [multimodal sample source](https://github.com/googleapis/js-genai/blob/4013660c2f772027a3ef06f2143ea1bcb2af35e3/sdk-samples/interactions_multimodal_input_text_and_image_with_generate_content.ts) confirms `inlineData: { mimeType, data: base64Image }` in user content parts. The sample's image fetch is not adopted; submitted websites are never fetched by this project.
- Installed SDK declarations and project typecheck verify the retained generic method/config usage, including `AbortSignal.timeout(12_000)`. SDK import is exercised by generic provider tests and Next.js build.

## Deliberate compatibility boundary

Keep the existing generic `models.generateContent` implementation to preserve the starter. No Interactions migration, remote agent, tool use, new live scam prompt, or image submission is implemented. Both SDK API surfaces appear in upstream docs; sample model identifiers are not substituted for the independently checked default. `GEMINI_MODEL` remains a server environment override.

No configured credentials were used, no model-list API was called, and no live Gemini response was obtained. Documentation/npm compatibility is verified; account-specific model access, quota, billing, actual latency, regional availability and live response behavior are unverified. All provider unit tests use injected synthetic responses and must not be represented as live integration evidence.

## Phase 3 update

The SDK remains pinned at 3.7.0 and the documented/configured model is `gemini-3.8-flash`. The new server-only `lib/server/gemini-provider.ts` uses the documented generateContent/inlineData/JSON-schema surface, low thinking, a 12-second deadline and disabled tools/retries. It validates and grounds results before scoring. The legacy public demo now runs locally; the consented scanner is the live-provider path.

Credentials became available in an ignored local environment file during Phase 3. Controlled synthetic live smoke tests were attempted, but Gemini returned unavailable results (including a deadline failure). No live success is claimed. See `PHASE_3_REPORT.md` for final test results, privacy/terms, and remaining verification blockers. Do not interpret the historical no-credentials paragraph above as current configuration state.

## Phase 3.2 current status

`gemini-3.5-flash-lite` passed direct minimal text, structured JSON and synthetic screenshot interpretation, then the actual application adapter's text grounding and screenshot/scoring tests. It is now the configurable default and local model selection. `gemini-3.8-flash` discovery was authenticated, but its direct minimal text took 33.714 seconds and its other diagnostic checks were not verified; the underlying earlier gateway failures are not conclusively diagnosed. Production remains at 12 seconds; diagnostics alone used up to 45 seconds.

For Flash-Lite, the adapter uses the model's documented default minimal thinking. The transport JSON schema preserves strict shape/enums while application Zod validation retains all numerical/string/array bounds; nested constraints rejected by the live endpoint are not transmitted. Incorrect source offsets can only be repaired by independent exact/unique source matching against original and masked text. See `PHASE_3_2_REPORT.md` for diagnostic timings, regression tests and scope limits. SDK remains pinned at 3.7.0.
