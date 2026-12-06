import { runSchema, modes, type BenchmarkRun } from "./contracts";
import { calculateMetrics } from "./metrics";

export function sanitizedRun(value: unknown): BenchmarkRun {
  // Strict whitelist: never serialize raw model text, explanations, errors,
  // request headers, transport objects, environment or credentials.
  return runSchema.parse(value);
}
export function toCsv(value: BenchmarkRun): string {
  const run = sanitizedRun(value);
  const quote = (v: string | number | null) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines: (string | number | null)[][] = [["id", "expected", "category", "language", "mode", "prediction", "score", "assessment_status", "latency_ms", "evidence_count", "indicators", "shared_provider_status", "provider_error", "unique_provider_requests", "provider_request_attempts"]];
  for (const r of run.rows) for (const mode of modes) lines.push([r.id, r.expected, r.category, r.language, mode, r[mode].prediction, r[mode].score, r[mode].assessmentStatus, r[mode].latencyMs, r[mode].evidenceCount, r[mode].indicators.join("|"), r.providerStatus, r.providerError, mode === "gemini" ? r.providerRequests : 0, mode === "gemini" ? r.providerAttempts ?? r.providerRequests : 0]);
  return lines.map(row => row.map(quote).join(",")).join("\n") + "\n";
}
export function summarize(run: BenchmarkRun) {
  return {
    datasetSha256: run.datasetSha256, threshold: run.threshold, model: run.model,
    uniqueProviderRequests: run.rows.filter(r => r.providerRequests > 0).length,
    providerRequestAttempts: run.rows.reduce((n, r) => n + (r.providerAttempts ?? r.providerRequests), 0),
    providerCompleted: run.rows.filter(r => r.providerStatus === "completed").length,
    providerFailed: run.rows.filter(r => ["error", "interrupted"].includes(r.providerStatus)).length,
    providerUnexecuted: run.rows.filter(r => r.providerStatus === "not_requested").length,
    modes: Object.fromEntries(modes.map(mode => [mode, calculateMetrics(run.rows, mode)])),
    pairedCompletedSubset: {
      composition: { scam: run.rows.filter(r => r.providerStatus === "completed" && r.expected === "scam").length, legitimate: run.rows.filter(r => r.providerStatus === "completed" && r.expected === "legitimate").length, ambiguous: run.rows.filter(r => r.providerStatus === "completed" && r.expected === "ambiguous").length },
      modes: Object.fromEntries(modes.map(mode => [mode, calculateMetrics(run.rows.filter(r => r.providerStatus === "completed"), mode)])),
    },
    categories: Object.fromEntries([...new Set(run.rows.map(r => r.category))].flatMap(category => {
      const rows = run.rows.filter(r => r.category === category);
      return rows.filter(r => r.expected !== "ambiguous").length >= 5 ? [[category, Object.fromEntries(modes.map(mode => [mode, calculateMetrics(rows, mode)]))]] : [];
    })),
  };
}
