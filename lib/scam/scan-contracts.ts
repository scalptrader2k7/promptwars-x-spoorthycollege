import { z } from "zod";
import { assessmentSchema, scanInputSchema, providerCheckSchema, evidenceSchema, contextReviewSchema, NO_CONTEXT_REVIEW } from "./contracts";

export const DISCLOSURE_VERSION = "2026-12-06";
export const PRIVACY_DISCLOSURE = {
  version: DISCLOSURE_VERSION,
  gemini: "Optional Gemini analysis sends redacted text or a metadata-stripped screenshot to Google. Redaction is incomplete; do not submit sensitive or personal information. Google may retain/process content; unpaid service data can be reviewed and used for improvement. Confirm you reviewed the content before opting in.",
  safeBrowsing: "Optional non-commercial Google Safe Browsing checks send four-byte URL hash prefixes, not full URLs. Hashes can still reveal information. Advisory provided by Google. Results may miss threats or flag benign sites; no match does not establish safety.",
  rendering: "Render submitted URLs and all evidence as inert text. Do not embed pages, execute HTML, auto-navigate or linkify suspect destinations. Reporting links must resolve through curated resource IDs.",
} as const;
export const consentSchema = z.strictObject({
  gemini: z.boolean().default(false), safeBrowsing: z.boolean().default(false),
  reviewedNonSensitive: z.boolean().default(false),
  disclosureVersion: z.literal(DISCLOSURE_VERSION).optional(),
}).refine(v => (!(v.gemini || v.safeBrowsing) || v.disclosureVersion === DISCLOSURE_VERSION) && (!v.gemini || v.reviewedNonSensitive), "External checks require current disclosure consent; Gemini also requires non-sensitive content review");
export const scanRequestSchema = z.strictObject({ input: scanInputSchema, consent: consentSchema.default({ gemini: false, safeBrowsing: false, reviewedNonSensitive: false }) });
export const imageAnalysisSchema = z.strictObject({
  status: z.enum(["not_requested", "unavailable", "interpreted", "uncertain"]),
  transcription: z.string().max(8_000).nullable(),
  provenance: z.literal("ai_inference"),
  limitation: z.string().min(1).max(500),
});
export const reputationResultSchema = z.strictObject({
  url: z.string().min(1).max(2_048),
  origin: z.enum(["submitted_text", "unverified_image_transcription"]),
  status: z.enum(["no_known_match", "threat_match", "not_assessed", "provider_unavailable"]),
  threatTypes: z.array(z.enum(["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"])).max(4),
  checkedAt: z.number().int().min(0).nullable(), validUntil: z.number().int().min(0).nullable(),
});
export const contextResultSchema = z.strictObject({
  contextReview: contextReviewSchema.default(NO_CONTEXT_REVIEW),
  check: providerCheckSchema, evidence: z.array(evidenceSchema).max(30),
  image: imageAnalysisSchema,
  limitations: z.array(z.string().max(500)).max(10),
});
export const reputationResponseSchema = z.strictObject({
  check: providerCheckSchema,
  results: z.array(reputationResultSchema).max(5),
});
export const scanResponseSchema = z.strictObject({
  assessment: assessmentSchema,
  imageAnalysis: imageAnalysisSchema,
  reputation: z.array(reputationResultSchema).max(10),
  imageUrls: z.array(z.strictObject({ url: z.string().max(2_048), origin: z.literal("unverified_image_transcription") })).max(5),
  notices: z.array(z.strictObject({
    kind: z.enum(["privacy", "limitation", "google_threat_warning"]),
    text: z.string().min(1).max(1_000),
    attribution: z.string().max(80).nullable(),
    learnMore: z.array(z.string().url().max(300)).max(4),
    subject: z.string().max(2_048).nullable(),
  })).max(15),
});
export type ScanRequest = z.infer<typeof scanRequestSchema>;
export type ScanResponse = z.infer<typeof scanResponseSchema>;
export type ContextResult = z.infer<typeof contextResultSchema>;
export type ReputationResult = z.infer<typeof reputationResultSchema>;
export type ReputationResponse = z.infer<typeof reputationResponseSchema>;
