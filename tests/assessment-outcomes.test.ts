// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assessmentSchema, NO_CONTEXT_REVIEW, type ContextReview } from "../lib/scam/contracts";
import { normalizeInput } from "../lib/scam/input";
import { assessDeterministically } from "../lib/scam/engine";
import { scoreEvidence } from "../lib/scam/scoring";
import { createGeminiProvider } from "../lib/server/gemini-provider";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";
import { runScan } from "../lib/server/scan";
import { scanRequestSchema } from "../lib/scam/scan-contracts";

const legitimate = [
  "Your bank statement for November is available in your official banking app. Never share your OTP or password with anyone.",
  "The college library will close at 5 pm on Friday. Please return borrowed books at the desk. No payment or account details are required.",
];
const review = (content: string): ContextReview => ({ status: "assessable", source: { field: "content", start: 0, end: content.length, snippet: content }, provenance: "ai_inference" });
const consent = { gemini: true, reviewedNonSensitive: true, disclosureVersion: "2026-12-06" };
function gemini(content: string, overrides: Record<string, unknown> = {}) {
  return createGeminiProvider({ apiKey: () => "synthetic-key", transport: async () => ({ text: JSON.stringify({
    findings: [], contextReview: { status: "assessable", source: review(content).source }, image: { status: "not_applicable", transcription: null }, ...overrides,
  }) }) });
}
const reputation = createSafeBrowsingProvider({ apiKey: () => undefined });

describe("completed no-indicator assessment versus insufficient evidence", () => {
  it.each(legitimate)("represents reviewed legitimate text with no fabricated number: %s", async content => {
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), { gemini: gemini(content), reputation });
    expect(result.assessment.risk).toMatchObject({ score: null, status: "no_indicators", severity: "low", evidenceIds: [] });
    expect(result.assessment.evidence).toEqual([]);
    expect(result.assessment.contextReview).toEqual(review(content));
    expect(result.assessment.providers[0]?.status).toBe("completed");
    expect(assessmentSchema.safeParse(result.assessment).success).toBe(true);
  });
  it.each(["gpay tax smt", "hi", "...", "please check this"])("keeps genuinely unclear context insufficient despite completed transport: %s", async content => {
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), { gemini: gemini(content, { contextReview: { status: "insufficient_context", source: null } }), reputation });
    expect(result.assessment.providers[0]?.status).toBe("completed");
    expect(result.assessment.risk).toMatchObject({ score: null, status: "insufficient_evidence", severity: "insufficient_evidence" });
  });
  it.each(["Send your OTP immediately.", "Your account will be blocked. Send your OTP immediately.", "Guaranteed job. Pay a registration fee before the interview."])("preserves malicious local scoring even if Gemini reports no findings: %s", async content => {
    const local = assessDeterministically({ mode: "text", content });
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), { gemini: gemini(content), reputation });
    expect(result.assessment.risk).toEqual(local.risk);
    expect(result.assessment.evidence).toEqual(local.evidence);
    expect(result.assessment.risk.score).toBeGreaterThan(0);
    expect(result.assessment.risk.status).toBe("assessed");
  });
  it("cannot use benign wording to subtract a malicious demand", async () => {
    const content = `${legitimate[0]} Send your OTP immediately.`;
    const before = assessDeterministically({ mode: "text", content });
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), { gemini: gemini(content), reputation });
    expect(result.assessment.risk).toEqual(before.risk);
    expect(result.assessment.risk.score).toBeGreaterThan(0);
  });
  it("does not infer sufficient context from provider completion or local/reputation no-match alone", async () => {
    const content = legitimate[1]!;
    expect(assessDeterministically({ mode: "text", content }).risk.status).toBe("insufficient_evidence");
    expect(scoreEvidence([])).toEqual(scoreEvidence([], NO_CONTEXT_REVIEW));
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), {
      gemini: { analyze: async () => ({ check: { provider: "gemini", availability: "available", status: "completed", detail: "Legacy fixture without an explicit context review" }, evidence: [] }) }, reputation,
    });
    expect(result.assessment.risk.status).toBe("insufficient_evidence");
  });
  it.each(["wrong_quote", "sender_only", "masked_secret", "discarded_finding"])("does not convert invalid/rejected material into a benign result: %s", async scenario => {
    const content = scenario === "masked_secret" ? "My password: privatepassword123. Please check this message." : legitimate[1]!;
    const source = review(content).source!;
    const overrides: Record<string, unknown> = {};
    if (scenario === "wrong_quote") overrides.contextReview = { status: "assessable", source: { ...source, snippet: "x".repeat(content.length) } };
    if (scenario === "sender_only") overrides.contextReview = { status: "assessable", source: { ...source, field: "sender" } };
    if (scenario === "discarded_finding") overrides.findings = [{ indicator: "credential_request", category: "phishing", manipulation: null, explanation: "Unsupported fixture", source: { ...source, snippet: "x".repeat(content.length) }, imageObservation: null }];
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content }, consent }), { gemini: gemini(content, overrides), reputation });
    expect(result.assessment.contextReview?.status).not.toBe("assessable");
    expect(result.assessment.risk.status).not.toBe("no_indicators");
  });
  it("rejects ungrounded or unsupported no-indicator envelopes at the shared contract boundary", () => {
    const content = legitimate[1]!;
    const base = assessDeterministically({ mode: "text", content });
    const noIndicators = { ...base, contextReview: review(content), risk: scoreEvidence([], review(content)) };
    expect(assessmentSchema.safeParse(noIndicators).success).toBe(false); // no completed provider
    const completed = { ...noIndicators, providers: [{ provider: "gemini", availability: "available", status: "completed", detail: "Fixture" }] };
    expect(assessmentSchema.safeParse(completed).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...completed, contextReview: review("wrong source") }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...completed, contextReview: NO_CONTEXT_REVIEW }).success).toBe(false);
  });
  it("keeps missing keys, disabled configuration and unrequested checks distinct without provider calls", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const disabled = await createSafeBrowsingProvider({ apiKey: () => "synthetic-key", enabled: () => false, fetch: fetcher }).check(["https://example.com/"]);
    expect(disabled.check).toMatchObject({ availability: "disabled", status: "not_assessed" });
    const missing = await createSafeBrowsingProvider({ apiKey: () => undefined, enabled: () => true, fetch: fetcher }).check(["https://example.com/"]);
    expect(missing.check.availability).toBe("not_configured");
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "url", url: "https://example.com/" } }));
    expect(result.assessment.providers.every(provider => provider.availability === "not_checked")).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not use screenshot/URL-only content reviews to establish low detected risk", async () => {
    const input = normalizeInput({ mode: "url", url: "https://example.com/" });
    const result = await gemini(input.url).analyze(input);
    expect(result.contextReview?.status).not.toBe("assessable");
    expect(scoreEvidence([], result.contextReview).status).toBe("insufficient_evidence");
  });
});
