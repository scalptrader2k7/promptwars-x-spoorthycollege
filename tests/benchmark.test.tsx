import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import datasetRaw from "../benchmark/dataset.json";
import manifest from "../benchmark/frozen-manifest.json";
import policy from "../benchmark/policy.json";
import { datasetSchema, runSchema, type BenchmarkRun, type BenchmarkRow } from "../lib/benchmark/contracts";
import { calculateMetrics, emptyRow, emptyMeasurement, latency } from "../lib/benchmark/metrics";
import { classifyRisk, evaluateRules, evaluateShared } from "../lib/benchmark/evaluate";
import { sanitizedRun, summarize, toCsv } from "../lib/benchmark/serialize";
import { BenchmarkResults } from "../components/benchmark-results";

const dataset = datasetSchema.parse(datasetRaw);
function fixtureRun(): BenchmarkRun {
  return runSchema.parse({ formatVersion: 1, datasetVersion: dataset.version, datasetSha256: manifest.datasetSha256, policySha256: manifest.policySha256, detectorSha256: "a".repeat(64), model: "synthetic-test-only", threshold: 15, origin: "infrastructure_test", createdAt: "2026-12-06T00:00:00.000Z", updatedAt: "2026-12-06T00:00:00.000Z", rows: dataset.cases.map(emptyRow) });
}
function metricRows(): BenchmarkRow[] {
  const rows = dataset.cases.filter(c => ["S001", "S002", "S003", "S004", "S005", "L001", "L002", "L003"].includes(c.id)).map(emptyRow);
  const predictions = ["scam", "legitimate", "abstain", "error", "unexecuted", "legitimate", "scam", "abstain"] as const;
  rows.forEach((r, i) => { r.rules = emptyMeasurement(predictions[i]); });
  return rows;
}
describe("frozen dataset", () => {
  it("validates 100 unique independently authored records with 50/40/10 labels", () => {
    expect(dataset.cases).toHaveLength(100);
    expect(new Set(dataset.cases.map(c => c.id)).size).toBe(100);
    expect(dataset.cases.filter(c => c.expected === "scam")).toHaveLength(50);
    expect(dataset.cases.filter(c => c.expected === "legitimate")).toHaveLength(40);
    expect(dataset.cases.filter(c => c.expected === "ambiguous")).toHaveLength(10);
    expect(dataset.cases.find(c => c.regression)?.id).toBe("S050");
    expect(new Set(dataset.cases.map(c => c.language))).toEqual(new Set(["en", "hi", "te", "mixed"]));
  });
  it.each(["duplicate_id", "duplicate_content", "composition", "encoding", "missing_rationale", "invalid_mode"])("rejects invalid dataset: %s", mutation => {
    const d = structuredClone(datasetRaw);
    if (mutation === "duplicate_id") d.cases[1]!.id = d.cases[0]!.id;
    if (mutation === "duplicate_content") d.cases[1]!.content = d.cases[0]!.content;
    if (mutation === "composition") d.cases[0]!.expected = "ambiguous";
    if (mutation === "encoding") d.cases[4]!.content = "????";
    if (mutation === "missing_rationale") d.cases[0]!.rationale = "";
    if (mutation === "invalid_mode") d.cases[0]!.inputType = "screenshot";
    expect(datasetSchema.safeParse(d).success).toBe(false);
  });
  it("verifies frozen dataset/policy and all unchanged production detector hashes", () => {
    const hash = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
    expect(hash("benchmark/dataset.json")).toBe(manifest.datasetSha256);
    expect(hash("benchmark/policy.json")).toBe(manifest.policySha256);
    for (const [file, checksum] of Object.entries(manifest.detectorFiles)) expect(hash(file)).toBe(checksum);
    expect(policy.positiveScoreThreshold).toBe(15);
    expect(policy.safeBrowsing).toBe(false);
  });
  it("does not copy the existing Phase 7.3 fixture", () => {
    const existing = readFileSync("tests/fixtures/progression.ts", "utf8").split("`")[1];
    expect(dataset.cases.some(c => c.content === existing)).toBe(false);
  });
});
describe("metrics and confusion matrices", () => {
  it("calculates binary errors and retains abstentions/errors/unexecuted in all-case denominators", () => {
    const m = calculateMetrics(metricRows(), "rules");
    expect([m.tp, m.tn, m.fp, m.fn]).toEqual([1, 1, 1, 1]);
    expect(m.matrix.scam).toEqual({ scam: 1, legitimate: 1, abstain: 1, error: 1, unexecuted: 1 });
    expect(m.matrix.legitimate).toEqual({ scam: 1, legitimate: 1, abstain: 1, error: 0, unexecuted: 0 });
    expect(m.accuracy).toBe(2 / 8);
    expect(m.precision).toBe(0.5);
    expect(m.recall).toBe(1 / 5);
    expect(m.f1).toBeCloseTo(2 / 7);
    expect(m.falsePositiveRate).toBe(1 / 3);
    expect(m.falseNegativeRate).toBe(1 / 5);
    expect(m.missedPositiveRate).toBe(4 / 5);
    expect(m.coverage).toBe(0.5);
    expect(m.abstentionRate).toBe(0.25);
    expect(m.conditionalAccuracy).toBe(0.5);
    expect(m.conditionalRecall).toBe(0.5);
    expect([m.errors, m.unexecuted, m.abstentions]).toEqual([1, 1, 2]);
  });
  it("reports ambiguous predictions separately without changing binary metrics", () => {
    const rows = metricRows();
    const a = emptyRow(dataset.cases.find(c => c.expected === "ambiguous")!);
    a.rules = emptyMeasurement("scam");
    const m = calculateMetrics([...rows, a], "rules");
    expect(m.n).toBe(8);
    expect(m.accuracy).toBe(2 / 8);
    expect(m.ambiguous.scam).toBe(1);
  });
  it("handles zero denominators honestly", () => {
    const m = calculateMetrics([], "rules");
    for (const k of ["accuracy", "precision", "recall", "f1", "falsePositiveRate", "falseNegativeRate", "coverage"] as const) expect(m[k]).toBeNull();
    const missed = calculateMetrics([emptyRow(dataset.cases[0]!)], "rules");
    expect(missed.recall).toBe(0);
    expect(missed.precision).toBeNull();
    expect(missed.f1).toBeNull();
  });
  it("calculates nearest-rank P95 and median without mutating samples", () => {
    const values = [4, 1, 2, 3];
    expect(latency(values)).toEqual({ n: 4, medianMs: 2.5, p95Ms: 4 });
    expect(values).toEqual([4, 1, 2, 3]);
    expect(latency([])).toEqual({ n: 0, medianMs: null, p95Ms: null });
  });
});
describe("real-component isolation with infrastructure mocks only", () => {
  const c = { ...dataset.cases[0]!, inputType: "text" as const, content: "Send your password." };
  function mockContext() {
    return { check: { provider: "gemini", availability: "available", status: "completed", detail: "Infrastructure fixture only" }, evidence: [{ id: "ai:0:credential_request", indicator: "credential_request", category: "phishing", provenance: "ai_inference", explanation: "Credential request", source: { field: "content", start: 0, end: c.content.length, snippet: c.content }, subject: null, manipulation: null }], image: { status: "not_requested", transcription: null, provenance: "ai_inference", limitation: "No image" }, contextReview: { status: "insufficient_context", source: null, provenance: "ai_inference" }, limitations: [] };
  }
  it("rules execute without a provider; Gemini-only excludes deterministic evidence; hybrid reuses one call", async () => {
    const rules = evaluateRules(c);
    expect(rules.providerRequests).toBe(0);
    expect(rules.rules.score).toBe(45);
    const analyze = vi.fn().mockResolvedValue(mockContext());
    const r = await evaluateShared(c, rules, { analyze });
    expect(analyze).toHaveBeenCalledTimes(1);
    expect(analyze.mock.calls[0]![0].urls).toEqual([]);
    expect(r.gemini.score).toBe(15);
    expect(r.gemini.evidenceCount).toBe(1);
    expect(r.hybrid.score).toBe(45);
    expect(r.hybrid.evidenceCount).toBe(2);
    expect(r.providerRequests).toBe(1);
    expect(r.providerStatus).toBe("completed");
  });
  it.each(["Provider quota or rate limit reached.", "Provider deadline exceeded.", "secret-do-not-serialize"])("provider failure is never legitimate: %s", async detail => {
    const r = await evaluateShared(c, evaluateRules(c), { analyze: vi.fn().mockRejectedValue(new Error(detail)) });
    expect(r.gemini.prediction).toBe("error");
    expect(r.hybrid.prediction).toBe("error");
    expect(r.rules.prediction).toBe("scam");
    expect(JSON.stringify(r)).not.toContain(detail);
    expect(r.providerRequests).toBe(1);
  });
  it.each(["deterministic", "ungrounded"])("rejects provider-supplied %s findings", async kind => {
    const ctx = mockContext();
    if (kind === "deterministic") ctx.evidence[0]!.provenance = "deterministic_rule";
    else {
      ctx.evidence[0]!.source.snippet = "invented quotation";
      ctx.evidence[0]!.source.end = "invented quotation".length;
    }
    const r = await evaluateShared(c, evaluateRules(c), { analyze: vi.fn().mockResolvedValue(ctx) });
    expect(r.gemini.evidenceCount).toBe(0);
    expect(r.gemini.prediction).toBe("abstain");
    expect(r.hybrid.score).toBe(45);
  });
  it("keeps null insufficient evidence distinct from reviewed no-indicator negatives", () => {
    const base = evaluateRules({ ...c, content: "Hello there" });
    expect(base.rules.prediction).toBe("abstain");
    expect(classifyRisk({ score: null, severity: "low", status: "no_indicators", methodology: "heuristic_indicator_index_v1", evidenceIds: [] })).toBe("legitimate");
  });
});
describe("sanitized output and view", () => {
  it("round-trips strict JSON and CSV with 300 mode rows and no credentials/raw errors", () => {
    const run = fixtureRun();
    expect(sanitizedRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    const csv = toCsv(run);
    expect(csv.trim().split("\n")).toHaveLength(301);
    expect(csv).toContain('"unexecuted"');
    expect(JSON.stringify(run) + csv).not.toMatch(/apiKey|authorization|rawResponse|secret-do-not-serialize/);
    expect(() => sanitizedRun({ ...run, apiKey: "secret-do-not-serialize" })).toThrow();
    expect(() => sanitizedRun({ ...run, rows: run.rows.map((r, i) => i ? r : { ...r, rawError: "secret" }) })).toThrow();
  });
  it("counts unique shared provider requests without double billing hybrid", () => {
    const run = fixtureRun();
    run.rows[0]!.providerRequests = 1;
    run.rows[0]!.providerAttempts = 2;
    run.rows[0]!.providerStatus = "error";
    run.rows[0]!.providerError = "timeout";
    run.rows[0]!.gemini = emptyMeasurement("error");
    run.rows[0]!.hybrid = emptyMeasurement("error");
    expect(runSchema.safeParse(run).success).toBe(true);
    const summary = summarize(run);
    expect(summary.uniqueProviderRequests).toBe(1);
    expect(summary.providerRequestAttempts).toBe(2);
    expect(summary.providerFailed).toBe(1);
    expect(summary.providerUnexecuted).toBe(99);
    expect(summary.providerCompleted).toBe(0);
  });
  it("refuses duplicate or incomplete run records", () => {
    const run = fixtureRun();
    expect(runSchema.safeParse({ ...run, rows: [] }).success).toBe(false);
    run.rows[1] = run.rows[0]!;
    expect(runSchema.safeParse(run).success).toBe(false);
  });
  it("rejects provider errors disguised as completed or legitimate predictions", () => {
    const run = fixtureRun();
    const row = run.rows[0]!;
    row.providerStatus = "error";
    row.providerRequests = 1;
    row.providerError = "quota";
    row.gemini.prediction = "legitimate";
    expect(runSchema.safeParse(run).success).toBe(false);
    row.gemini = emptyMeasurement("error");
    row.hybrid = emptyMeasurement("error");
    expect(runSchema.safeParse(run).success).toBe(true);
  });
  it("shows unavailable for absent results and infrastructure mocks", () => {
    const { rerender } = render(createElement(BenchmarkResults, { run: null }));
    expect(screen.getByRole("heading", { name: "Benchmark unavailable" })).toBeInTheDocument();
    rerender(createElement(BenchmarkResults, { run: fixtureRun() }));
    expect(screen.getByRole("heading", { name: "Benchmark unavailable" })).toBeInTheDocument();
  });
  it("renders accessible comparison and matrices from sanitized measured rows, including incomplete states", () => {
    const run = fixtureRun();
    run.origin = "measured"; // UI fixture only: never written or reported as performance.
    render(createElement(BenchmarkResults, { run }));
    expect(screen.getByText(/Incomplete evaluation: 0 provider cases completed, 0 failed, 100 unexecuted/)).toBeInTheDocument();
    expect(screen.getAllByRole("table")).toHaveLength(4);
    expect(screen.getByText(/50 scam, 40 legitimate, 10 ambiguous/)).toBeInTheDocument();
    expect(screen.getByText(/AI-only scores are capped at 29/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByText("Undefined").length).toBeGreaterThan(0);
  });
});
