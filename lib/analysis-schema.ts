import { z } from "zod";

export const ANALYSIS_DISCLAIMER =
  "Generated for human review. Verify important outputs against primary sources." as const;

export const analyzeRequestSchema = z
  .object({
    inputText: z.string().trim().min(1, "Enter input text to analyze.").max(8000),
    context: z.string().trim().max(2000).optional().default(""),
    mode: z.enum(["standard", "demo"]).optional().default("standard"),
  })
  .strict();

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

export const analysisResultSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    summary: z.string().trim().min(1).max(1500),
    keyPoints: z.array(z.string().trim().min(1).max(300)).max(5),
    actionItems: z.array(z.string().trim().min(1).max(300)).max(5),
    confidence: z.enum(["high", "medium", "low"]),
    disclaimer: z.literal(ANALYSIS_DISCLAIMER),
  })
  .strict();

export type AnalysisResult = z.infer<typeof analysisResultSchema>;

export const fallbackReasonSchema = z.enum([
  "no_api_key",
  "api_unavailable",
  "invalid_ai_response",
  "demo_mode",
]);

export type FallbackReason = z.infer<typeof fallbackReasonSchema>;

export const analyzeResponseSchema = z
  .object({
    result: analysisResultSchema,
    processing: z
      .object({
        mode: z.enum(["gemini", "deterministic_fallback"]),
        fallbackReason: fallbackReasonSchema.optional(),
        model: z.string().trim().min(1).max(80).optional(),
        notice: z.string().trim().min(1).max(300),
      })
      .strict(),
  })
  .strict();

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
