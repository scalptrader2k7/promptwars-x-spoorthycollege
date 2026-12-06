import { assessmentSchema, type Assessment, type ProviderCheck } from "./contracts";
import { normalizeInput } from "./input";
import { analyzeText } from "./text";
import { analyzeUrls } from "./urls";
import { deduplicateEvidence, isGrounded } from "./evidence";
import { scoreEvidence } from "./scoring";
import { getGuidance } from "./guidance";

export const UNASSESSED_PROVIDERS: readonly ProviderCheck[] = [
  { provider: "gemini", availability: "not_checked", status: "not_assessed", detail: "Gemini was not requested by this local-only engine; configuration was not checked." },
  { provider: "safe_browsing", availability: "not_checked", status: "not_assessed", detail: "URL reputation was not requested by this local-only engine; configuration was not checked. No match would not establish safety." },
];

/** Local-only composition. No provider calls, IO, timestamps, retained image bytes or global scan state. */
export function assessDeterministically(raw: unknown): Assessment {
  const input = normalizeInput(raw);
  const evidence = deduplicateEvidence([...analyzeText(input), ...analyzeUrls(input.urls)])
    .filter(e => e.source !== null && isGrounded(e.source, input));
  return assessmentSchema.parse({
    input, evidence, risk: scoreEvidence(evidence), providers: UNASSESSED_PROVIDERS,
    recommendations: getGuidance(input.exposure, evidence.map(e => e.category)),
    limitations: [...input.limitations,
      "Heuristic risk-indicator index, not a probability of fraud. No findings do not establish safety.",
      "Contextual Gemini and independent URL reputation checks were not performed.",
      "English patterns and a small curated brand/shortener list have false positives and false negatives; sender identity is not authenticated."],
    processing: { mode: "deterministic", trace: [
      { step: "normalize", status: "completed" }, { step: "rules", status: "completed" },
      { step: "gemini", status: "not_assessed" }, { step: "safe_browsing", status: "not_assessed" },
      { step: "score", status: "completed" }, { step: "guidance", status: "completed" },
    ] },
  });
}
