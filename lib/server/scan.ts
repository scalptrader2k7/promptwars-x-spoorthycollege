import "server-only";
import { assessmentSchema, NO_CONTEXT_REVIEW, type Evidence } from "../scam/contracts";
import { assessDeterministically } from "../scam/engine";
import { isGrounded, deduplicateEvidence } from "../scam/evidence";
import { scoreEvidence } from "../scam/scoring";
import { extractUrls } from "../scam/urls";
import { getGuidance } from "../scam/guidance";
import { mapIndicatorsToScamDna, formatTacticExplanations, getTacticDetails } from "../scam/dna-mapping";
import { buildTrustChecklist } from "../scam/trust-checklist";
import { buildProgressionTimeline } from "../scam/progression";
import type { ContextAnalysisProvider, UrlReputationProvider } from "../scam/providers";
import { contextResultSchema, reputationResponseSchema, scanResponseSchema, PRIVACY_DISCLOSURE, type ContextResult, type ReputationResult, type ScanRequest, type ScanResponse } from "../scam/scan-contracts";
import { geminiScamProvider } from "./gemini-provider";
import { safeBrowsingProvider, MAX_REPUTATION_URLS } from "./safe-browsing-provider";
import { providerCheck, withDeadline, TIMEOUTS } from "./provider-utils";

export type ScanProviders = { gemini: ContextAnalysisProvider; reputation: UrlReputationProvider; now?: () => number };
const defaults: ScanProviders = { gemini: geminiScamProvider, reputation: safeBrowsingProvider };
const imageUnavailable = (hasImage: boolean): ContextResult["image"] => ({ status: hasImage ? "unavailable" : "not_requested", transcription: null, provenance: "ai_inference", limitation: hasImage ? "Image analysis unavailable. Only optional user-supplied context can be assessed as text." : "No image interpretation requested." });

/** Internal entry point: screenshot bytes must first pass parseScanRequest's decoder boundary. */
export async function runScan(request: ScanRequest, providers: ScanProviders = defaults): Promise<ScanResponse> {
  const local = assessDeterministically(request.input);
  const now = providers.now ?? Date.now;
  const hasImage = request.input.mode === "screenshot";
  const knownUrls = local.input.urls.map(u => u.normalized).slice(0, MAX_REPUTATION_URLS);
  const contextFallback = (detail: string, requested: boolean): ContextResult => ({ check: { ...providerCheck("gemini", detail, requested, requested ? "provider_unavailable" : "not_assessed"), ...(!requested ? { availability: "not_checked" as const } : {}) }, evidence: [], image: imageUnavailable(hasImage), limitations: [detail], contextReview: NO_CONTEXT_REVIEW });
  async function contextual(): Promise<ContextResult> {
    if (!request.consent.gemini) return contextFallback("Gemini was not requested; no submitted content was sent.", false);
    try {
      const raw = await withDeadline(() => providers.gemini.analyze(local.input, request.input.mode === "screenshot" ? request.input.image : undefined), TIMEOUTS.gemini + 500);
      const parsed = contextResultSchema.parse({ ...raw, image: raw.image ?? imageUnavailable(hasImage), limitations: raw.limitations ?? [] });
      if (parsed.check.provider !== "gemini") throw new Error("provider_identity");
      if (parsed.check.status !== "completed") return { ...parsed, evidence: [], image: imageUnavailable(hasImage), contextReview: NO_CONTEXT_REVIEW };
      const originalEvidenceCount = parsed.evidence.length;
      parsed.evidence = parsed.evidence.filter(e => e.provenance === "ai_inference" && e.indicator !== "reputation_threat" && (e.source ? isGrounded(e.source, local.input) : hasImage && parsed.image.status === "interpreted"));
      if (parsed.contextReview.status === "assessable" && (originalEvidenceCount !== parsed.evidence.length || !["text", "email"].includes(local.input.mode) ||
          parsed.contextReview.source?.field !== "content" || !isGrounded(parsed.contextReview.source, local.input))) parsed.contextReview = NO_CONTEXT_REVIEW;
      if (!hasImage) parsed.image = imageUnavailable(false);
      return parsed;
    } catch { return contextFallback("Gemini output was invalid or unavailable within the deadline.", true); }
  }
  async function reputation(urls: string[], origin: ReputationResult["origin"]): Promise<{ check: ScanResponse["assessment"]["providers"][number]; results: ReputationResult[] }> {
    const fallback = (requested: boolean) => ({ check: { ...providerCheck("safe_browsing", requested ? "URL reputation unavailable." : !request.consent.safeBrowsing ? "URL reputation was not requested; configuration was not checked." : "No eligible URLs supplied; configuration was not checked.", requested, requested ? "provider_unavailable" : "not_assessed"), ...(!requested ? { availability: "not_checked" as const } : {}) }, results: urls.map(url => ({ url, origin, status: requested ? "provider_unavailable" as const : "not_assessed" as const, threatTypes: [], checkedAt: null, validUntil: null })) });
    if (!request.consent.safeBrowsing || !urls.length) return fallback(false);
    try {
      const raw = await withDeadline(() => providers.reputation.check(urls), TIMEOUTS.safeBrowsing + 500);
      const parsed = reputationResponseSchema.parse({ check: raw.check, results: raw.results.map(r => ({ url: r.url, origin, status: r.status, threatTypes: r.threatTypes ?? [], checkedAt: r.checkedAt ?? null, validUntil: r.validUntil ?? null })) });
      if (parsed.check.provider !== "safe_browsing" || parsed.results.some(r => !urls.includes(r.url)) || new Set(parsed.results.map(r => r.url)).size !== parsed.results.length) throw new Error("invalid_reputation_subjects");
      for (const r of parsed.results) if (["threat_match", "no_known_match"].includes(r.status)) {
        if (parsed.check.availability !== "available" || r.checkedAt === null || r.validUntil === null || r.checkedAt > now() || r.validUntil <= now() || r.validUntil - r.checkedAt > 30 * 60_000 || now() - r.checkedAt > 30 * 60_000 || (r.status === "threat_match" && !r.threatTypes.length) || (r.status === "no_known_match" && r.threatTypes.length)) throw new Error("invalid_reputation_freshness");
      }
      return { check: parsed.check, results: urls.map(url => parsed.results.find(r => r.url === url) ?? fallback(false).results.find(r => r.url === url)!) };
    } catch { return fallback(true); }
  }
  // Independent text/known-URL operations start together. Image URL extraction depends on Gemini.
  const [context, knownReputation] = await Promise.all([contextual(), reputation(knownUrls, "submitted_text")]);
  const imageUrls = hasImage && context.image.status === "interpreted" && context.image.transcription
    ? extractUrls(context.image.transcription).slice(0, 5).map(u => ({ url: u.normalized, origin: "unverified_image_transcription" as const })) : [];
  local.input.unverifiedImageUrls = imageUrls.map(u => u.url);
  const imageCandidates = imageUrls.map(u => u.url).filter(u => !knownUrls.includes(u)).slice(0, MAX_REPUTATION_URLS - knownUrls.length);
  const imageReputation = imageCandidates.length ? await reputation(imageCandidates, "unverified_image_transcription") : null;
  const results = [...knownReputation.results, ...(imageReputation?.results ?? [])];
  for (const item of imageUrls) if (!results.some(r => r.url === item.url)) results.push({ ...item, status: "not_assessed", threatTypes: [], checkedAt: null, validUntil: null });
  // A fast reputation lookup can expire while concurrent Gemini/image work is still running.
  for (const r of results) if (["threat_match", "no_known_match"].includes(r.status) && (r.validUntil! <= now() || now() - r.checkedAt! >= 30 * 60_000)) {
    r.status = "provider_unavailable"; r.threatTypes = [];
  }
  const reputationEvidence: Evidence[] = results.filter(r => r.status === "threat_match" && r.validUntil! > now()).map((r, i) => ({
    id: `reputation:${i}:threat`, indicator: "reputation_threat", category: "phishing", provenance: "url_reputation", source: null, subject: r.url, manipulation: null,
    explanation: r.origin === "unverified_image_transcription" ? "Google reputation matched this URL; its presence in the screenshot depends on unverified AI transcription." : "Google Safe Browsing returned an exact, fresh threat-hash match for this URL.",
  }));
  const evidence = deduplicateEvidence([...local.evidence, ...context.evidence, ...reputationEvidence]);
  const checks = [knownReputation, ...(imageReputation ? [imageReputation] : [])];
  const repCheck = reputationEvidence.length ? providerCheck("safe_browsing", "Fresh exact threat-hash match. Other missing checks remain explicit per URL.", true, "threat_match")
    : results.some(r => r.status === "provider_unavailable") ? providerCheck("safe_browsing", "One or more URL reputation checks failed or expired before the response.")
    : checks.find(c => c.check.status === "provider_unavailable")?.check ?? checks.find(c => c.check.status === "no_known_match")?.check ?? checks[0]!.check;
  const limitations = local.limitations.filter(s => !s.startsWith("Contextual Gemini") && !s.startsWith("Image signature"));
  if (hasImage) limitations.push(context.image.limitation);
  limitations.push(...context.limitations, context.check.detail, repCheck.detail, "External checks require opt-in. A lack of known reputation matches does not establish safety; AI inference is not independently verified evidence.");
  if (local.input.urls.length > MAX_REPUTATION_URLS || imageUrls.length > imageCandidates.length) limitations.push("At most five unique URLs are checked per scan; additional or duplicate image URLs may be unassessed or covered by the submitted-text check.");
  local.input.limitations = local.input.limitations.filter(s => !s.startsWith("Image signature"));
  // Map validated evidence to Scam DNA tactics and trust checklist — no additional Gemini request.
  const risk = scoreEvidence(evidence, context.contextReview);
  const detectedTactics = mapIndicatorsToScamDna(evidence);
  const scamDna = formatTacticExplanations(detectedTactics, evidence).map(({ tactic, explanation, evidenceExcerpts }) => {
    const hasAi = evidenceExcerpts.some(e => e.provenance === "ai_inference");
    const hasNonAi = evidenceExcerpts.some(e => e.provenance !== "ai_inference");
    const source = hasAi && hasNonAi ? ("mixed" as const) : hasAi ? ("gemini" as const) : ("deterministic" as const);
    return {
      tactic,
      evidenceIds: evidenceExcerpts.map(e => e.id),
      contextualExplanation: explanation,
      defensiveRecommendation: getTacticDetails(tactic)?.defensiveRecommendation ?? "",
      source,
    };
  });
  const trustChecklist = buildTrustChecklist({ input: local.input, evidence, risk, scamDna });
  const assessment = assessmentSchema.parse({ ...local, evidence, contextReview: context.contextReview, risk, providers: [context.check, repCheck],
    recommendations: getGuidance(local.input.exposure, evidence.map(e => e.category)), limitations: [...new Set(limitations)].slice(0, 20),
    processing: { mode: context.check.status === "completed" || results.some(r => ["threat_match", "no_known_match"].includes(r.status)) ? "hybrid" : "deterministic",
      trace: [{ step: "normalize", status: "completed" }, { step: "rules", status: "completed" }, { step: "gemini", status: context.check.status }, { step: "safe_browsing", status: repCheck.status }, { step: "score", status: "completed" }, { step: "guidance", status: "completed" }] },
    scamDna,
    trustChecklist,
    progressionTimeline: buildProgressionTimeline(local.input, evidence, scamDna),
  });
  const notices: ScanResponse["notices"] = [{ kind: "privacy", text: PRIVACY_DISCLOSURE.rendering, attribution: null, learnMore: [], subject: null },
    { kind: "limitation", text: "Risk is a heuristic indicator index, not a probability of fraud. Missing checks and no known matches do not establish safety.", attribution: null, learnMore: [], subject: null }];
  for (const r of results.filter(r => r.status === "threat_match")) notices.push({ kind: "google_threat_warning", subject: r.url,
    text: "This destination may pose a phishing, malware or unwanted-software risk. Google's list can contain errors or miss threats. Avoid opening it and verify independently. An image-derived destination may have been transcribed incorrectly.",
    attribution: "Advisory provided by Google", learnMore: ["https://developers.google.com/safe-browsing/v4/usage-limits", "https://support.google.com/webmasters/answer/6350487", "https://www.google.com/about/unwanted-software-policy.html", "https://www.antiphishing.org/"] });
  return scanResponseSchema.parse({ assessment, imageAnalysis: context.image, reputation: results, imageUrls, notices });
}
