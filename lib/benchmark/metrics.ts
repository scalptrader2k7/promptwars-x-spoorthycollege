import { type BenchmarkCase, type BenchmarkRow, type Measurement, type Mode } from "./contracts";

const divide = (a: number, b: number) => b ? a / b : null;
export function latency(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return { n, medianMs: n ? (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2 : null, p95Ms: n ? sorted[Math.ceil(n * 0.95) - 1]! : null };
}
export function calculateMetrics(rows: readonly BenchmarkRow[], mode: Mode) {
  const definitive = rows.filter(r => r.expected !== "ambiguous");
  const matrix = {
    scam: { scam: 0, legitimate: 0, abstain: 0, error: 0, unexecuted: 0 },
    legitimate: { scam: 0, legitimate: 0, abstain: 0, error: 0, unexecuted: 0 },
  };
  for (const r of definitive) if (r.expected !== "ambiguous") matrix[r.expected][r[mode].prediction]++;
  const tp = matrix.scam.scam, tn = matrix.legitimate.legitimate, fp = matrix.legitimate.scam, fn = matrix.scam.legitimate;
  const positives = definitive.filter(r => r.expected === "scam").length;
  const negatives = definitive.length - positives;
  const classified = tp + tn + fp + fn;
  const precision = divide(tp, tp + fp), recall = divide(tp, positives);
  const f1 = precision === null || recall === null ? null : precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall);
  const ambiguous = rows.filter(r => r.expected === "ambiguous");
  return {
    n: definitive.length, tp, tn, fp, fn, matrix,
    accuracy: divide(tp + tn, definitive.length), precision, recall, f1,
    falsePositiveRate: divide(fp, negatives), falseNegativeRate: divide(fn, positives),
    missedPositiveRate: divide(positives - tp, positives),
    conditionalAccuracy: divide(tp + tn, classified), conditionalRecall: divide(tp, tp + fn),
    coverage: divide(classified, definitive.length),
    abstentions: definitive.filter(r => r[mode].prediction === "abstain").length,
    abstentionRate: divide(definitive.filter(r => r[mode].prediction === "abstain").length, definitive.length),
    errors: definitive.filter(r => r[mode].prediction === "error").length,
    unexecuted: definitive.filter(r => r[mode].prediction === "unexecuted").length,
    completed: definitive.filter(r => !["error", "unexecuted"].includes(r[mode].prediction)).length,
    ambiguous: Object.fromEntries(["scam", "legitimate", "abstain", "error", "unexecuted"].map(p => [p, ambiguous.filter(r => r[mode].prediction === p).length])),
    latency: latency(rows.flatMap(r => r[mode].latencyMs === null ? [] : [r[mode].latencyMs!])),
    falsePositiveIds: definitive.filter(r => r.expected === "legitimate" && r[mode].prediction === "scam").map(r => r.id),
    falseNegativeIds: definitive.filter(r => r.expected === "scam" && r[mode].prediction === "legitimate").map(r => r.id),
    missedScamIds: definitive.filter(r => r.expected === "scam" && r[mode].prediction !== "scam").map(r => r.id),
  };
}
export const emptyMeasurement = (prediction: Measurement["prediction"] = "unexecuted"): Measurement => ({ prediction, score: null, assessmentStatus: null, latencyMs: null, evidenceCount: 0, indicators: [] });
export function emptyRow(c: BenchmarkCase): BenchmarkRow {
  return { id: c.id, expected: c.expected, category: c.category, language: c.language, rules: emptyMeasurement(), gemini: emptyMeasurement(), hybrid: emptyMeasurement(), providerRequests: 0, providerStatus: "not_requested", providerError: null, providerLatencyMs: null };
}
