import { describe, expect, it } from "vitest";
import { assessmentSchema, evidenceSchema, MAX_SCREENSHOT_BYTES, providerCheckSchema, riskSchema, scanInputSchema } from "../lib/scam/contracts";
import { normalizeInput } from "../lib/scam/input";
import { assessDeterministically } from "../lib/scam/engine";

describe("scam contracts and input boundaries", () => {
  it.each([
    { mode: "text", content: "hello" }, { mode: "url", url: "https://example.com" },
    { mode: "email", content: "Hello", sender: "Recruiter <jobs@example.com>" },
  ])("normalizes valid $mode input", raw => {
    const result = normalizeInput(raw);
    expect(result.exposure).toBe("received");
    expect(assessmentSchema.safeParse(assessDeterministically(raw)).success).toBe(true);
  });
  it.each([
    { mode: "text", content: "" }, { mode: "text", content: "   " }, { mode: "text", content: "x".repeat(8001) },
    { mode: "text", content: "hi", extra: true }, { mode: "email", content: "hi", sender: "x".repeat(321) },
    { mode: "url", url: "x", exposure: "unknown" }, { mode: "video", content: "hi" },
    { mode: "screenshot", image: { mimeType: "image/svg+xml", bytes: new Uint8Array([1]) } },
    { mode: "screenshot", image: { mimeType: "image/png", bytes: new Uint8Array(MAX_SCREENSHOT_BYTES + 1) } },
    { mode: "screenshot", image: { mimeType: "image/png", bytes: new Uint8Array() } },
  ])("rejects malformed input %#", raw => expect(scanInputSchema.safeParse(raw).success).toBe(false));
  it("checks signature, accepts the size boundary, and does not retain image bytes", () => {
    const bytes = new Uint8Array(MAX_SCREENSHOT_BYTES);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    const result = assessDeterministically({ mode: "screenshot", image: { mimeType: "image/png", bytes } });
    expect(result.input).not.toHaveProperty("image");
    expect(result.risk.score).toBeNull();
    expect(result.limitations.join(" ")).toContain("OCR");
    expect(() => normalizeInput({ mode: "screenshot", image: { mimeType: "image/png", bytes: new Uint8Array([1, 2, 3]) } })).toThrow("signature");
  });
  it("preserves raw text offsets and supplied sender without authenticating it", () => {
    const input = normalizeInput({ mode: "email", content: "  Send your OTP now. ", sender: "Bank" });
    expect(input.content).toBe("  Send your OTP now. "); expect(input.sender).toBe("Bank");
  });
  it("rejects incoherent provider and risk states", () => {
    expect(providerCheckSchema.safeParse({ provider: "safe_browsing", availability: "unavailable", status: "no_known_match", detail: "" }).success).toBe(false);
    for (const status of ["no_known_match", "threat_match", "not_assessed", "provider_unavailable"] as const) {
      expect(providerCheckSchema.safeParse({ provider: "safe_browsing", availability: "available", status, detail: "" }).success).toBe(true);
    }
    expect(riskSchema.safeParse({ score: 0, severity: "insufficient_evidence", status: "assessed", methodology: "heuristic_indicator_index_v1", evidenceIds: [] }).success).toBe(false);
  });
  it("rejects invented reputation provenance and invalid spans", () => {
    const e = assessDeterministically({ mode: "text", content: "Send your OTP." }).evidence[0]!;
    expect(evidenceSchema.safeParse({ ...e, indicator: "reputation_threat" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ ...e, source: { ...e.source, end: 0 } }).success).toBe(false);
    expect(evidenceSchema.safeParse({ ...e, surprise: true }).success).toBe(false);
  });
  it("rejects ungrounded assessments, dangling evidence IDs and duplicate providers", () => {
    const result = assessDeterministically({ mode: "text", content: "Send your OTP." });
    const altered = structuredClone(result);
    altered.evidence[0]!.source!.snippet = "x".repeat(altered.evidence[0]!.source!.snippet.length);
    expect(assessmentSchema.safeParse(altered).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...result, risk: { ...result.risk, evidenceIds: ["missing"] } }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...result, providers: [result.providers[0], result.providers[0]] }).success).toBe(false);
  });
});
