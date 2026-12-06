import { describe, expect, it } from "vitest";
import { type Evidence, type Indicator } from "../lib/scam/contracts";
import { deduplicateEvidence } from "../lib/scam/evidence";
import { assessDeterministically } from "../lib/scam/engine";
import { getGuidance, getOfficialResource, OFFICIAL_RESOURCES } from "../lib/scam/guidance";
import { scoreEvidence, SIGNAL_POLICY } from "../lib/scam/scoring";

function evidence(indicator: Indicator, provenance: Evidence["provenance"] = "deterministic_rule"): Evidence {
  return { id: `test:${indicator}`, indicator, category: "phishing", provenance, explanation: "Synthetic scoring fixture",
    source: { field: "content", start: 0, end: 4, snippet: "test" }, subject: indicator === "reputation_threat" ? "https://example.com/" : null, manipulation: null };
}

describe("transparent heuristic risk scoring", () => {
  it("returns null when evidence is insufficient or unavailable", () => {
    expect(scoreEvidence([]).score).toBeNull();
    expect(scoreEvidence([evidence("urgency", "unavailable")]).score).toBeNull();
  });
  it("deduplicates IDs and semantic repeats without score inflation", () => {
    const e = evidence("credential_request");
    expect(deduplicateEvidence([e, e, { ...e, id: "different" }])).toHaveLength(1);
    expect(scoreEvidence([e, e, { ...e, id: "different" }]).score).toBe(45);
  });
  it("uses the maximum per correlated group", () => {
    expect(scoreEvidence([evidence("payment_request"), evidence("advance_fee")]).score).toBe(40);
    expect(scoreEvidence([evidence("urgency"), evidence("threat")]).score).toBe(25);
    expect(scoreEvidence([evidence("shortener"), evidence("userinfo"), evidence("punycode")]).score).toBe(20);
  });
  it("caps a combination of weak signals below high risk", () => {
    const weak = Object.entries(SIGNAL_POLICY).filter(([, p]) => p.weak).map(([key]) => evidence(key as Indicator));
    expect(scoreEvidence(weak).score).toBe(49);
    expect(scoreEvidence(weak).severity).toBe("moderate");
  });
  it("caps AI inference alone and preserves its provenance", () => {
    const ai = [evidence("credential_request", "ai_inference"), evidence("remote_access", "ai_inference"), evidence("advance_fee", "ai_inference")];
    expect(scoreEvidence(ai).score).toBe(29); expect(ai[0]!.provenance).toBe("ai_inference");
  });
  it("weights a reputation threat strongly and clamps totals to 100", () => {
    expect(scoreEvidence([evidence("reputation_threat", "url_reputation")]).score).toBe(90);
    expect(scoreEvidence([evidence("reputation_threat", "url_reputation"), evidence("credential_request")]).score).toBe(100);
  });
  it.each([
    [["urgency"], "low", 10], [["payment_request"], "moderate", 30],
    [["credential_request", "authority_claim"], "high", 60],
    [["credential_request", "authority_claim", "userinfo"], "critical", 80],
    [["credential_request", "threat", "authority_claim"], "critical", 85],
  ] as const)("uses documented thresholds for %j", (indicators, severity, score) => {
    const result = scoreEvidence(indicators.map(i => evidence(i)));
    expect(result.severity).toBe(severity); expect(result.score).toBe(score);
  });
  it("is deterministic including when evidence order changes", () => {
    const items = [evidence("credential_request"), evidence("urgency"), evidence("threat")];
    expect(scoreEvidence(items)).toEqual(scoreEvidence([...items].reverse()));
    const raw = { mode: "text", content: "Send your OTP immediately." };
    expect(assessDeterministically(raw)).toEqual(assessDeterministically(raw));
  });
  it("keeps missing provider checks explicit rather than reporting a clean reputation", () => {
    const result = assessDeterministically({ mode: "url", url: "https://example.com/" });
    expect(result.providers.every(p => p.status === "not_assessed")).toBe(true);
    expect(result.risk.score).toBeNull();
    expect(result.processing.mode).toBe("deterministic");
  });
});

describe("stage-specific prevention and recovery", () => {
  it.each(["received", "clicked", "disclosed", "paid"] as const)("provides actionable guidance for %s", stage => {
    const result = getGuidance(stage, ["remote_access", "advance_fee", "impersonation"]);
    expect(result.length).toBeGreaterThan(3);
    expect(result.some(r => r.id === "verify")).toBe(true);
    expect(result.some(r => r.id === "category:remote")).toBe(true);
    if (stage === "received") expect(result.some(r => r.resource === "chakshu")).toBe(true);
    if (stage === "clicked") expect(result.some(r => r.id === "clicked:contain")).toBe(true);
    if (stage === "disclosed") expect(result.some(r => r.id === "disclosed:secure")).toBe(true);
    if (stage === "paid") {
      expect(result.some(r => r.resource === "financial_1930")).toBe(true);
      expect(result.some(r => r.resource === "cybercrime")).toBe(true);
      expect(result.some(r => /does not guarantee recovery/.test(r.text))).toBe(true);
      expect(result.some(r => r.resource === "chakshu")).toBe(false);
    }
    for (const item of result) if (item.resource) expect(getOfficialResource(item.resource)).toBeDefined();
  });
  it("only resolves curated official reporting destinations", () => {
    expect(Object.values(OFFICIAL_RESOURCES).map(v => v.destination)).toEqual([
      "https://cybercrime.gov.in/", "tel:1930", "https://www.sancharsaathi.gov.in/", "https://cybercrime.gov.in/Webform/cyber_suspect.aspx",
    ]);
    expect(() => getOfficialResource("https://untrusted.example/report")).toThrow();
    expect(getGuidance("received", []).some(r => r.id.startsWith("category:"))).toBe(false);
  });
});
