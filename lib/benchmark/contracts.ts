import { z } from "zod";
import { indicatorSchema } from "../scam/contracts";

export const modes = ["rules", "gemini", "hybrid"] as const;
export type Mode = typeof modes[number];
export const labelSchema = z.enum(["scam", "legitimate", "ambiguous"]);
export const caseSchema = z.strictObject({
  id: z.string().regex(/^[SLA]\d{3}$/), inputType: z.enum(["text", "email", "url"]),
  content: z.string().min(1).max(8000), expected: labelSchema,
  category: z.string().regex(/^[a-z_]+$/), language: z.enum(["en", "hi", "te", "mixed"]),
  rationale: z.string().min(20).max(1000), regression: z.boolean(),
});
export const datasetSchema = z.strictObject({ version: z.string().min(1), authorship: z.string().min(20), cases: z.array(caseSchema).length(100) }).superRefine((d, ctx) => {
  if (new Set(d.cases.map(c => c.id)).size !== 100) ctx.addIssue({ code: "custom", message: "Duplicate case IDs" });
  if (new Set(d.cases.map(c => c.content)).size !== 100) ctx.addIssue({ code: "custom", message: "Duplicate case content" });
  for (const [label, count] of [["scam", 50], ["legitimate", 40], ["ambiguous", 10]] as const) {
    if (d.cases.filter(c => c.expected === label).length !== count) ctx.addIssue({ code: "custom", message: "Dataset composition must be 50/40/10" });
  }
  if (d.cases.filter(c => c.regression).length !== 1) ctx.addIssue({ code: "custom", message: "Exactly one identified suppression regression required" });
  if (d.cases.some(c => c.language === "hi" && !/[\u0900-\u097f]/u.test(c.content) || c.language === "te" && !/[\u0c00-\u0c7f]/u.test(c.content))) ctx.addIssue({ code: "custom", message: "Language text encoding missing" });
});
export type BenchmarkCase = z.infer<typeof caseSchema>;
export type Dataset = z.infer<typeof datasetSchema>;
export const predictionSchema = z.enum(["scam", "legitimate", "abstain", "error", "unexecuted"]);
export const measurementSchema = z.strictObject({
  prediction: predictionSchema, score: z.number().min(0).max(100).nullable(),
  assessmentStatus: z.enum(["assessed", "no_indicators", "insufficient_evidence", "not_assessed"]).nullable(),
  latencyMs: z.number().finite().min(0).nullable(),
  evidenceCount: z.number().int().min(0).max(200), indicators: z.array(indicatorSchema).max(200),
});
export type Measurement = z.infer<typeof measurementSchema>;
export const errorSchema = z.enum(["quota", "timeout", "access", "invalid_or_unavailable", "interrupted"]);
export const rowSchema = z.strictObject({
  id: caseSchema.shape.id, expected: labelSchema, category: caseSchema.shape.category, language: caseSchema.shape.language,
  rules: measurementSchema, gemini: measurementSchema, hybrid: measurementSchema,
  providerRequests: z.number().int().min(0).max(1),
  providerAttempts: z.number().int().min(0).max(2).optional(),
  providerStatus: z.enum(["not_requested", "completed", "error", "interrupted"]),
  providerError: errorSchema.nullable(), providerLatencyMs: z.number().finite().min(0).nullable(),
}).superRefine((r, ctx) => {
  const ai = [r.gemini.prediction, r.hybrid.prediction];
  const attempts = r.providerAttempts ?? r.providerRequests;
  if (r.providerStatus === "not_requested" ? r.providerRequests !== 0 || attempts !== 0 || r.providerError !== null || ai.some(p => p !== "unexecuted") :
      r.providerStatus === "completed" ? r.providerRequests !== 1 || attempts < 1 || r.providerError !== null || ai.some(p => ["error", "unexecuted"].includes(p)) :
      r.providerRequests !== 1 || attempts < 1 || r.providerError === null || ai.some(p => p !== "error")) ctx.addIssue({ code: "custom", message: "Inconsistent provider outcome" });
});
export type BenchmarkRow = z.infer<typeof rowSchema>;
export const runSchema = z.strictObject({
  formatVersion: z.literal(1), datasetVersion: z.string().min(1), datasetSha256: z.string().regex(/^[a-f0-9]{64}$/),
  policySha256: z.string().regex(/^[a-f0-9]{64}$/), detectorSha256: z.string().regex(/^[a-f0-9]{64}$/),
  model: z.string().regex(/^[a-z0-9][a-z0-9._/-]{0,119}$/),
  threshold: z.literal(15), origin: z.enum(["measured", "infrastructure_test"]),
  createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  rows: z.array(rowSchema).length(100),
}).superRefine((r, ctx) => {
  if (new Set(r.rows.map(row => row.id)).size !== r.rows.length) ctx.addIssue({ code: "custom", message: "Duplicate result IDs" });
});
export type BenchmarkRun = z.infer<typeof runSchema>;
