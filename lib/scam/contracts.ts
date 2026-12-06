import { z } from "zod";
import { buildProgressionTimeline } from "./progression";

export const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
const id = z.string().min(1).max(120).regex(/^[a-z0-9_:.\-]+$/);
const text = z.string().min(1).max(8_000).refine(v => /\S/u.test(v), "Content must contain non-whitespace text");
export const exposureStageSchema = z.enum(["received", "clicked", "disclosed", "paid"]);
export const categorySchema = z.enum(["phishing", "payment_fraud", "advance_fee", "fake_reward", "impersonation", "remote_access", "unknown"]);
export const indicatorSchema = z.enum([
  "urgency", "threat", "credential_request", "payment_request", "advance_fee", "unrealistic_reward",
  "authority_claim", "remote_access", "avoid_verification", "ip_host", "userinfo", "punycode",
  "shortener", "brand_impersonation", "subdomain_pattern", "url_structure", "reputation_threat",
]);

export const manipulationSchema = z.enum(["time_pressure", "fear", "authority", "greed", "secrecy", "technical_control"]);

export const scamDnaTacticSchema = z.enum([
  "urgency", "fear", "authority_impersonation", "financial_temptation", "trust_building",
  "secrecy_isolation", "misleading_social_proof", "credential_harvesting", "advance_fee_manipulation",
  "emotional_manipulation", "false_scarcity", "discouragement_of_independent_verification",
]);

export type ScamDnaTactic = z.infer<typeof scamDnaTacticSchema>;

export type ScamDnaTacticCategory = "psychological_manipulation" | "fraud_mechanism";

export interface ScamDnaTacticDetails {
  name: string;
  definition: string;
  whyItMatters: string;
  defensiveRecommendation: string;
  category: ScamDnaTacticCategory;
}

export const provenanceSchema = z.enum(["deterministic_rule", "url_reputation", "ai_inference", "unavailable"]);
export const checkStatusSchema = z.enum(["not_assessed", "provider_unavailable", "completed", "no_known_match", "threat_match"]);
export const providerCheckSchema = z.strictObject({
  provider: z.enum(["gemini", "safe_browsing"]),
  availability: z.enum(["not_configured", "not_checked", "disabled", "available", "unavailable"]),
  status: checkStatusSchema,
  detail: z.string().max(500),
}).superRefine((v, ctx) => {
  if ((v.availability !== "available" && !["not_assessed", "provider_unavailable"].includes(v.status)) ||
      (v.provider === "gemini" && ["no_known_match", "threat_match"].includes(v.status))) {
    ctx.addIssue({ code: "custom", message: "Inconsistent provider status" });
  }
});
export const sourceSpanSchema = z.strictObject({
  field: z.enum(["content", "sender", "context", "url"]),
  start: z.number().int().min(0).max(8_000),
  end: z.number().int().min(1).max(8_000),
  snippet: z.string().min(1).max(2_048),
}).refine(v => v.end > v.start && v.end - v.start === v.snippet.length, "Invalid source span");
export const evidenceSchema = z.strictObject({
  id,
  indicator: indicatorSchema,
  category: categorySchema,
  provenance: provenanceSchema,
  explanation: z.string().min(1).max(500),
  source: sourceSpanSchema.nullable(),
  subject: z.string().min(1).max(2_048).nullable(),
  manipulation: manipulationSchema.nullable(),
}).superRefine((v, ctx) => {
  if (v.provenance === "deterministic_rule" && !v.source) ctx.addIssue({ code: "custom", message: "Rule evidence requires source" });
  if (v.indicator === "reputation_threat" && (v.provenance !== "url_reputation" || !v.subject)) ctx.addIssue({ code: "custom", message: "Threat evidence requires reputation provenance and URL" });
});
export const extractedUrlSchema = z.strictObject({
  normalized: z.string().min(1).max(2_048),
  hostname: z.string().min(1).max(253),
  source: sourceSpanSchema,
});
export const contextReviewSchema = z.strictObject({
  status: z.enum(["not_assessed", "insufficient_context", "assessable"]),
  source: sourceSpanSchema.nullable(),
  provenance: z.literal("ai_inference"),
}).refine(v => v.status === "assessable" ? v.source !== null : v.source === null, "Assessable context requires a supported quotation");
export type ContextReview = z.infer<typeof contextReviewSchema>;
export const NO_CONTEXT_REVIEW: ContextReview = { status: "not_assessed", source: null, provenance: "ai_inference" };
/** Scam DNA — manipulation tactics and fraud mechanisms, mapped to evidence. */
export const scamDnaTaxonomy: Readonly<Record<ScamDnaTactic, ScamDnaTacticDetails>> = {
  urgency: {
    name: "Urgency and time pressure",
    definition: "Messages create a false sense of immediate deadlines to provoke hasty decisions.",
    whyItMatters: "Urgency bypasses careful evaluation; victims act before verifying claims.",
    defensiveRecommendation: "Take a deliberate pause. Independently verify the claimed deadline through official channels before acting.",
    category: "psychological_manipulation",
  },
  fear: {
    name: "Fear and intimidation",
    definition: "Threats of consequences — account suspension, legal action, arrest, or financial loss — are used to induce panic.",
    whyItMatters: "Fear short-circuits critical thinking; recipients comply to avoid imagined or exaggerated consequences.",
    defensiveRecommendation: "Pause and assess the threat independently. Contact the claimed institution through a known official number or website.",
    category: "psychological_manipulation",
  },
  authority_impersonation: {
    name: "Authority impersonation",
    definition: "Messages falsely claim to represent banks, government agencies, or trusted authorities to lend credibility to demands.",
    whyItMatters: "Authority claims exploit trust hierarchies; victims comply without independent verification.",
    defensiveRecommendation: "Never treat a message's claimed authority as verified. Independently contact the organization through published channels.",
    category: "psychological_manipulation",
  },
  financial_temptation: {
    name: "Financial temptation",
    definition: "Appeals to lucrative stipends, rewards, or financial gains that may reduce skepticism when paired with other risk signals.",
    whyItMatters: "Attractive financial incentives can distract from verifying whether a request is legitimate.",
    defensiveRecommendation: "High compensation or rewards alone do not establish fraud; verify the offer independently through official channels.",
    category: "psychological_manipulation",
  },
  trust_building: {
    name: "Trust building",
    definition: "Messages establish false credibility through purported shared connections, institutional affiliation, or prolonged rapport.",
    whyItMatters: "Pre-existing trust reduces skepticism; victims lower their guard before the manipulative core emerges.",
    defensiveRecommendation: "Verify any claimed relationship or affiliation independently. Be cautious of rapid intimacy in unsolicited messages.",
    category: "psychological_manipulation",
  },
  secrecy_isolation: {
    name: "Secrecy and isolation",
    definition: "Victims are discouraged from seeking external advice or told to keep the matter confidential, sometimes framed as 'between us' or 'just between us and the bank'.",
    whyItMatters: "Isolation prevents third-party validation; the scam can proceed without external scrutiny.",
    defensiveRecommendation: "Always discuss suspicious messages with a trusted person or official source before taking action. No legitimate authority demands secrecy.",
    category: "psychological_manipulation",
  },
  misleading_social_proof: {
    name: "Misleading social proof",
    definition: "Claims of widespread participation, endorsement, or popularity create a false consensus that the opportunity is legitimate.",
    whyItMatters: "Social proof leverages the human tendency to conform; victims assume correctness from apparent popularity.",
    defensiveRecommendation: "Seek independent verification. Popularity does not guarantee legitimacy, especially in unsolicited communications.",
    category: "psychological_manipulation",
  },
  credential_harvesting: {
    name: "Credential harvesting",
    definition: "Direct or indirect requests for usernames, passwords, OTPs, PINs, or other authentication factors.",
    whyItMatters: "Stolen credentials provide immediate unauthorized access to accounts, systems, or financial assets.",
    defensiveRecommendation: "Never share OTPs, passwords, or PINs via message. Legitimate institutions never request these outside verified channels.",
    category: "fraud_mechanism",
  },
  advance_fee_manipulation: {
    name: "Advance-fee manipulation",
    definition: "Benefits or releases are conditioned on an upfront payment, such as a registration fee, processing charge, or 'tax' on a supposed windfall.",
    whyItMatters: "Victims pay money they will never recoup if the promised benefit is fraudulent.",
    defensiveRecommendation: "Avoid paying upfront registration or processing fees before verifying the employer or offer through official channels.",
    category: "fraud_mechanism",
  },
  emotional_manipulation: {
    name: "Emotional manipulation",
    definition: "Messages exploit strong emotions — excitement, hope, greed, sympathy, or anger — to bypass rational evaluation.",
    whyItMatters: "High emotional state impairs critical thinking; victims act on feeling rather than evidence.",
    defensiveRecommendation: "Step away when feeling strong emotion. Re-assess the message with a calm mind. Verify claims independently.",
    category: "psychological_manipulation",
  },
  false_scarcity: {
    name: "False scarcity",
    definition: "Artificial limits — 'only 3 spots left', 'offer ends tonight' — create urgency based on non-existent demand.",
    whyItMatters: "Scarcity triggers loss aversion; victims fear missing out and act before verifying.",
    defensiveRecommendation: "Legitimate opportunities rarely require rushed decisions based on artificial limits.",
    category: "psychological_manipulation",
  },
  discouragement_of_independent_verification: {
    name: "Discouragement of independent verification",
    definition: "Messages explicitly or implicitly warn against contacting banks, police, family, or other sources, sometimes claiming 'it will alert the scammer' or 'it won't help'.",
    whyItMatters: "Suppressing verification isolates the victim and prevents external validation of the claim.",
    defensiveRecommendation: "Always contact the claimed institution through a known official channel. Do not follow instructions to avoid verification.",
    category: "psychological_manipulation",
  },
};

const base = { exposure: exposureStageSchema.default("received") };
export const scanInputSchema = z.discriminatedUnion("mode", [
  z.strictObject({ ...base, mode: z.literal("text"), content: text }),
  z.strictObject({ ...base, mode: z.literal("url"), url: z.string().trim().min(1).max(2_048) }),
  z.strictObject({ ...base, mode: z.literal("email"), content: text, sender: z.string().trim().min(1).max(320).optional() }),
  z.strictObject({ ...base, mode: z.literal("screenshot"), image: z.strictObject({
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    bytes: z.instanceof(Uint8Array).refine(b => b.byteLength > 0 && b.byteLength <= MAX_SCREENSHOT_BYTES, "Image must be 1 byte to 3 MiB"),
  }), context: z.string().max(8_000).optional() }),
]);
export const normalizedInputSchema = z.strictObject({
  mode: z.enum(["text", "url", "email", "screenshot"]),
  exposure: exposureStageSchema,
  content: z.string().max(8_000), sender: z.string().max(320), context: z.string().max(8_000), url: z.string().max(2_048),
  urls: z.array(extractedUrlSchema).max(50),
  unverifiedImageUrls: z.array(z.string().min(1).max(2_048)).max(5).optional(),
  limitations: z.array(z.string().min(1).max(500)).max(20),
});
export const riskSchema = z.strictObject({
  score: z.number().int().min(0).max(100).nullable(),
  severity: z.enum(["insufficient_evidence", "low", "moderate", "high", "critical"]),
  status: z.enum(["assessed", "no_indicators", "insufficient_evidence", "not_assessed"]),
  methodology: z.literal("heuristic_indicator_index_v1"),
  evidenceIds: z.array(id).max(200),
}).refine(v => v.score === null
  ? v.status === "no_indicators" ? v.severity === "low" && v.evidenceIds.length === 0 : v.status !== "assessed" && v.severity === "insufficient_evidence"
  : v.status === "assessed" && v.severity === (v.score >= 80 ? "critical" : v.score >= 60 ? "high" : v.score >= 30 ? "moderate" : "low"), "Inconsistent risk result");
export const resourceIdSchema = z.enum(["cybercrime", "financial_1930", "chakshu", "i4c_suspect"]);
export const recommendationSchema = z.strictObject({
  id, text: z.string().min(1).max(600), resource: resourceIdSchema.nullable(),
});
export const scamDnaEvidenceSchema = z.strictObject({
  tactic: scamDnaTacticSchema,
  evidenceIds: z.array(id).max(20),
  contextualExplanation: z.string().min(1).max(500).optional(),
  defensiveRecommendation: z.string().min(1).max(500).optional(),
  source: z.enum(["deterministic", "gemini", "mixed"]).default("deterministic"),
}).superRefine((v, ctx) => {
  if (v.tactic && v.evidenceIds.length === 0) ctx.addIssue({ code: "custom", message: "Tactic detection requires evidence IDs" });
});

export type ScamDnaEvidence = z.infer<typeof scamDnaEvidenceSchema>;

export const trustChecklistItemSchema = z.strictObject({
  id,
  instruction: z.string().min(1).max(280),
  whyItMatters: z.string().min(1).max(320),
  officialChannel: z.string().min(1).max(160).nullable(),
  evidenceIds: z.array(id).max(20),
});
export type TrustChecklistItem = z.infer<typeof trustChecklistItemSchema>;

const progressionObservationSchema = z.strictObject({
  stage: z.enum(["Urgency or intimidation", "Credential request", "Upfront payment request", "Attractive offer", "Authority claim", "Suppression of independent verification", "Remote access request"]),
  evidenceIds: z.array(id).min(1).max(200),
  quotation: z.string().min(1).max(2048),
  explanation: z.string().min(1).max(500),
});
export const progressionTimelineSchema = z.strictObject({
  status: z.enum(["not_applicable", "insufficient_structure", "insufficient_evidence", "available"]),
  turns: z.array(z.strictObject({
    id, order: z.number().int().min(1).max(100), speaker: z.string().min(1).max(60),
    timestamp: z.string().min(1).max(60).nullable(),
    start: z.number().int().min(0).max(8000), end: z.number().int().min(1).max(8000),
    observations: z.array(progressionObservationSchema).max(200), tactics: z.array(scamDnaTacticSchema).max(12),
  })).max(100),
  checkpoints: z.array(z.strictObject({
    id, turnId: id, evidenceIds: z.array(id).min(1).max(200), quotation: z.string().min(1).max(2048),
    explanation: z.string().min(1).max(500), recommendation: z.string().min(1).max(500), strength: z.enum(["pause", "strong"]),
  })).max(200),
  earliestDangerCheckpointId: id.nullable(),
});
export type ProgressionTimeline = z.infer<typeof progressionTimelineSchema>;

export const assessmentSchema = z.strictObject({
  input: normalizedInputSchema,
  evidence: z.array(evidenceSchema).max(200),
  risk: riskSchema,
  providers: z.array(providerCheckSchema).max(2),
  contextReview: contextReviewSchema.optional(),
  recommendations: z.array(recommendationSchema).max(20),
  limitations: z.array(z.string().min(1).max(500)).max(20),
  processing: z.strictObject({
    mode: z.enum(["deterministic", "hybrid", "ai_only"]),
    trace: z.array(z.strictObject({ step: id, status: checkStatusSchema })).max(10),
  }),
  scamDna: z.array(scamDnaEvidenceSchema).max(12).optional(),
  trustChecklist: z.array(trustChecklistItemSchema).max(12).optional(),
  progressionTimeline: progressionTimelineSchema.optional(),
}).superRefine((v, ctx) => {
  // Reconstruct the canonical projection at both server and client boundaries. This
  // validates ordering, source spans, quotations, tactic/evidence/turn IDs and the
  // earliest strong checkpoint together; an arbitrary supported ID is not enough.
  if (v.progressionTimeline && JSON.stringify(v.progressionTimeline) !== JSON.stringify(progressionTimelineSchema.parse(buildProgressionTimeline(v.input, v.evidence, v.scamDna)))) {
    ctx.addIssue({ code: "custom", message: "Progression timeline must match grounded conversation evidence", path: ["progressionTimeline"] });
  }
  const review = v.contextReview;
  if (review?.status === "assessable" && (!review.source || !["text", "email"].includes(v.input.mode) || review.source.field !== "content" ||
      v.input.content.slice(review.source.start, review.source.end) !== review.source.snippet ||
      !v.providers.some(p => p.provider === "gemini" && p.availability === "available" && p.status === "completed"))) {
    ctx.addIssue({ code: "custom", message: "Context review requires completed Gemini and grounded original message/email text" });
  }
  if (v.risk.status === "no_indicators" && (review?.status !== "assessable" || v.evidence.length !== 0)) {
    ctx.addIssue({ code: "custom", message: "No-indicator assessment requires explicit context review and no findings" });
  }
  const ids = new Set(v.evidence.map(e => e.id));
  if (ids.size !== v.evidence.length || v.risk.evidenceIds.some(id => !ids.has(id))) {
    ctx.addIssue({ code: "custom", message: "Evidence IDs must be unique and referenced risk IDs must exist" });
  }
  if (v.scamDna?.some(entry => entry.evidenceIds.some(id => !ids.has(id)))) {
    ctx.addIssue({ code: "custom", message: "Scam DNA entries must reference existing evidence IDs" });
  }
  if (v.trustChecklist?.some(entry => entry.evidenceIds.some(id => !ids.has(id)))) {
    ctx.addIssue({ code: "custom", message: "Trust checklist entries must reference existing evidence IDs" });
  }
  if (new Set(v.providers.map(p => p.provider)).size !== v.providers.length) {
    ctx.addIssue({ code: "custom", message: "Duplicate provider check" });
  }
  for (const e of v.evidence) {
    if (e.source && v.input[e.source.field].slice(e.source.start, e.source.end) !== e.source.snippet) {
      ctx.addIssue({ code: "custom", message: "Evidence snippet does not match source" });
    }
    if (e.provenance === "url_reputation" && (!(v.input.urls.some(u => u.normalized === e.subject) || v.input.unverifiedImageUrls?.includes(e.subject ?? "")) ||
        !v.providers.some(p => p.provider === "safe_browsing" && p.availability === "available" && p.status === "threat_match"))) {
      ctx.addIssue({ code: "custom", message: "Reputation evidence requires an assessed URL and threat check" });
    }
  }
});
export type ScanInput = z.infer<typeof scanInputSchema>;
export type NormalizedInput = z.infer<typeof normalizedInputSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type Indicator = z.infer<typeof indicatorSchema>;
export type Category = z.infer<typeof categorySchema>;
export type ExposureStage = z.infer<typeof exposureStageSchema>;
export type ProviderCheck = z.infer<typeof providerCheckSchema>;
export type Risk = z.infer<typeof riskSchema>;
export type Recommendation = z.infer<typeof recommendationSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
