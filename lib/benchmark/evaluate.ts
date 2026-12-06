import "server-only";
import type { Risk, Evidence } from "../scam/contracts";
import { assessDeterministically } from "../scam/engine";
import { normalizeInput } from "../scam/input";
import { deduplicateEvidence, isGrounded } from "../scam/evidence";
import { scoreEvidence } from "../scam/scoring";
import { contextResultSchema } from "../scam/scan-contracts";
import { NO_CONTEXT_REVIEW } from "../scam/contracts";
import type { ContextResult } from "../scam/scan-contracts";
import type { ContextAnalysisProvider } from "../scam/providers";
import { runScan } from "../server/scan";
import { type BenchmarkCase, type BenchmarkRow, type Measurement } from "./contracts";
import { emptyMeasurement, emptyRow } from "./metrics";

export const ALERT_THRESHOLD = 15;
export function classifyRisk(risk: Risk): Measurement["prediction"] {
  return risk.status === "assessed" && risk.score !== null ? risk.score >= ALERT_THRESHOLD ? "scam" : "legitimate" : risk.status === "no_indicators" ? "legitimate" : "abstain";
}
export function inputFor(c: BenchmarkCase) {
  return c.inputType === "url" ? { mode: "url" as const, url: c.content } : { mode: c.inputType, content: c.content };
}
function measure(risk: Risk, evidence: Evidence[], ms: number): Measurement {
  return { prediction: classifyRisk(risk), score: risk.score, assessmentStatus: risk.status, latencyMs: ms, evidenceCount: evidence.length, indicators: [...new Set(evidence.map(e => e.indicator))] };
}
export function evaluateRules(c: BenchmarkCase): BenchmarkRow {
  const start = performance.now();
  const result = assessDeterministically(inputFor(c));
  return { ...emptyRow(c), rules: measure(result.risk, result.evidence, performance.now() - start) };
}
export async function evaluateShared(c: BenchmarkCase, row: BenchmarkRow, provider: ContextAnalysisProvider): Promise<BenchmarkRow> {
  const input = normalizeInput(inputFor(c));
  const start = performance.now();
  let context: ContextResult;
  try {
    // No deterministic URL hints enter Gemini-only inference. Original fields stay
    // unchanged for normal masking and grounding in the real production adapter.
    context = contextResultSchema.parse(await provider.analyze({ ...input, urls: [] }));
    if (context.check.provider !== "gemini" || context.check.status !== "completed" || context.check.availability !== "available") throw new Error(context.check.detail);
    const originalCount = context.evidence.length;
    context.evidence = deduplicateEvidence(context.evidence.filter(e => e.provenance === "ai_inference" && e.indicator !== "reputation_threat" && e.source && isGrounded(e.source, input)));
    if (context.contextReview.status === "assessable" && (originalCount !== context.evidence.length || !["text", "email"].includes(input.mode) || context.contextReview.source?.field !== "content" || !isGrounded(context.contextReview.source, input))) context.contextReview = NO_CONTEXT_REVIEW;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "";
    const providerError = /quota|rate limit/i.test(detail) ? "quota" : /deadline|timeout/i.test(detail) ? "timeout" : /credentials|access denied/i.test(detail) ? "access" : "invalid_or_unavailable";
    const ms = performance.now() - start;
    // Preserve separately observable rules, but never silently score a failed
    // comparative hybrid experiment as a completed AI/hybrid evaluation.
    return { ...row, gemini: { ...emptyMeasurement("error"), latencyMs: ms }, hybrid: { ...emptyMeasurement("error"), latencyMs: ms }, providerRequests: 1, providerStatus: "error", providerError, providerLatencyMs: ms };
  }
  const providerMs = performance.now() - start;
  const aiRisk = scoreEvidence(context.evidence, context.contextReview);
  const gemini = measure(aiRisk, context.evidence, performance.now() - start);
  const composeStart = performance.now();
  const hybrid = await runScan({ input: { ...inputFor(c), exposure: "received" }, consent: { gemini: true, reviewedNonSensitive: true, safeBrowsing: false, disclosureVersion: "2026-12-06" } }, {
    gemini: { analyze: async () => context },
    reputation: { check: async () => { throw new Error("Benchmark must not call Safe Browsing"); } },
  });
  return { ...row, gemini, hybrid: measure(hybrid.assessment.risk, hybrid.assessment.evidence, providerMs + performance.now() - composeStart), providerRequests: 1, providerStatus: "completed", providerError: null, providerLatencyMs: providerMs };
}
