import {
  ANALYSIS_DISCLAIMER,
  type AnalysisResult,
  type AnalyzeRequest,
  type FallbackReason,
} from "@/lib/analysis-schema";

/**
 * Produces a deterministic, zero-network analysis object when Gemini is
 * unconfigured, unavailable, or demo mode is explicitly requested.
 */
export function createFallbackAnalysis(
  request: AnalyzeRequest,
  reason: FallbackReason,
): AnalysisResult {
  const words = request.inputText.split(/\s+/).filter(Boolean).length;
  const hasContext = Boolean(request.context.trim());
  const reasonLabel =
    reason === "demo_mode"
      ? "Demo mode active"
      : "Deterministic fallback active (Gemini unavailable)";

  return {
    title: "Structured Analysis (Deterministic Fallback)",
    summary: `${reasonLabel}. Processed ${words} word${words === 1 ? "" : "s"} of input${
      hasContext ? " with additional context" : ""
    } locally without calling an external AI model.`,
    keyPoints: [
      `Input length: ${request.inputText.length} characters across ${words} words.`,
      hasContext
        ? "Additional user context was provided alongside the primary input."
        : "No additional context field was supplied.",
      "Output conforms to the strict application schema for safe UI rendering.",
    ],
    actionItems: [
      reason === "demo_mode"
        ? "Review the privacy disclosure and explicitly opt in before using external scam analysis."
        : "Configure GEMINI_API_KEY in .env.local to enable live Gemini responses.",
      "Review structured items before persisting or acting on them.",
    ],
    confidence: "medium",
    disclaimer: ANALYSIS_DISCLAIMER,
  };
}
