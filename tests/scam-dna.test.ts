import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { handleScanRequest } from "../app/api/scan/route";
import { ScanResults } from "../components/scanner/scan-results";
import { assessmentSchema, scamDnaEvidenceSchema, type Evidence } from "../lib/scam/contracts";
import { formatTacticExplanations, mapIndicatorsToScamDna } from "../lib/scam/dna-mapping";
import { assessDeterministically } from "../lib/scam/engine";
import { DISCLOSURE_VERSION, scanRequestSchema, scanResponseSchema, type ScanResponse } from "../lib/scam/scan-contracts";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";
import { runScan } from "../lib/server/scan";

function makeEvidence(
  id: string,
  indicator: Evidence["indicator"],
  provenance: Evidence["provenance"] = "deterministic_rule",
  snippet = "sample snippet",
): Evidence {
  return {
    id,
    indicator,
    category: "phishing",
    provenance,
    explanation: `Detected ${indicator}`,
    source: provenance === "deterministic_rule" ? { field: "content", start: 0, end: snippet.length, snippet } : null,
    subject: null,
    manipulation: null,
  };
}

function baseScanResponse(content = "The library closes at 5 pm."): ScanResponse {
  return scanResponseSchema.parse({
    assessment: { ...assessDeterministically({ mode: "text", content, exposure: "received" }), scamDna: [] },
    imageAnalysis: { status: "not_requested", transcription: null, provenance: "ai_inference", limitation: "No image requested." },
    reputation: [],
    imageUrls: [],
    notices: [],
  });
}

describe("Scam DNA mapping, contracts, and integration", () => {
  it("maps evidence indicators to tactics and requires actual scarcity evidence for false_scarcity", () => {
    const items = [
      makeEvidence("e1", "urgency"),
      makeEvidence("e2", "threat"),
      makeEvidence("e3", "credential_request"),
      makeEvidence("e4", "payment_request"),
      makeEvidence("e5", "advance_fee"),
      makeEvidence("e6", "unrealistic_reward", "deterministic_rule", "Only 3 spots left for this reward"),
      makeEvidence("e7", "authority_claim"),
      makeEvidence("e8", "remote_access"),
      makeEvidence("e9", "avoid_verification"),
      makeEvidence("e10", "shortener"),
    ];

    const tactics = mapIndicatorsToScamDna(items);
    expect(tactics).toEqual([
      "urgency",
      "fear",
      "credential_harvesting",
      "financial_temptation",
      "advance_fee_manipulation",
      "false_scarcity",
      "authority_impersonation",
      "secrecy_isolation",
      "discouragement_of_independent_verification",
    ]);

    const formatted = formatTacticExplanations(tactics, items);
    expect(formatted).toHaveLength(tactics.length);
    const scarcity = formatted.find(entry => entry.tactic === "false_scarcity");
    expect(scarcity?.evidenceExcerpts.map(e => e.id)).toEqual(["e6"]);
  });

  it("deduplicates duplicate tactics and bounds contextualExplanation length", () => {
    const items = [
      makeEvidence("a1", "authority_claim"),
      makeEvidence("a2", "brand_impersonation"),
      ...Array.from({ length: 10 }, (_, idx) => ({
        ...makeEvidence(`u${idx}`, "urgency"),
        explanation: `Long explanation ${idx}: ${"x".repeat(80)}`,
      })),
    ];

    const tactics = mapIndicatorsToScamDna(items);
    expect(tactics).toEqual(["authority_impersonation", "urgency"]);

    const formatted = formatTacticExplanations(tactics, items);
    const authority = formatted.find(entry => entry.tactic === "authority_impersonation");
    expect(authority?.evidenceExcerpts.map(e => e.id)).toEqual(["a1", "a2"]);
    for (const entry of formatted) {
      expect(entry.explanation.length).toBeLessThanOrEqual(500);
    }
  });

  it("rejects unsupported evidence references and ungrounded AI findings", async () => {
    expect(scamDnaEvidenceSchema.safeParse({ tactic: "urgency", evidenceIds: [] }).success).toBe(false);

    const base = assessDeterministically({ mode: "text", content: "Send your OTP immediately." });
    expect(
      assessmentSchema.safeParse({
        ...base,
        scamDna: [{ tactic: "urgency", evidenceIds: ["nonexistent-id"], source: "deterministic" }],
      }).success,
    ).toBe(false);

    const geminiAnalyze = vi.fn(async () => ({
      check: { provider: "gemini" as const, availability: "available" as const, status: "completed" as const, detail: "mock" },
      evidence: [
        {
          id: "ai:0:urgency",
          indicator: "urgency" as const,
          category: "phishing" as const,
          provenance: "ai_inference" as const,
          explanation: "Ungrounded claim",
          source: { field: "content" as const, start: 0, end: 11, snippet: "Not present" },
          subject: null,
          manipulation: "time_pressure" as const,
        },
      ],
    }));

    const result = await runScan(
      scanRequestSchema.parse({
        input: { mode: "text", content: "Hello team, meeting at 4 pm.", exposure: "received" },
        consent: { gemini: true, safeBrowsing: false, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION },
      }),
      { gemini: { analyze: geminiAnalyze }, reputation: createSafeBrowsingProvider({ apiKey: () => undefined }) },
    );
    expect(result.assessment.scamDna).toEqual([]);
  });

  it("produces no tactics for legitimate banking warnings, urgent announcements, or ambiguous content", async () => {
    const scenarios = [
      "Your bank statement for November is available in your official banking app. Never share your OTP or password with anyone.",
      "Urgent: the college library will close at 5 pm today for maintenance. No payment or verification is needed.",
      "gpay tax smt",
    ];
    const geminiAnalyze = vi.fn();

    for (const content of scenarios) {
      const result = await runScan(
        scanRequestSchema.parse({ input: { mode: "text", content, exposure: "received" } }),
        { gemini: { analyze: geminiAnalyze }, reputation: createSafeBrowsingProvider({ apiKey: () => undefined }) },
      );
      expect(result.assessment.scamDna).toEqual([]);
    }
    expect(geminiAnalyze).not.toHaveBeenCalled();
  });

  it("maps screenshot AI inference evidence with gemini source provenance", async () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const geminiAnalyze = vi.fn(async () => ({
      check: { provider: "gemini" as const, availability: "available" as const, status: "completed" as const, detail: "mock" },
      evidence: [
        {
          id: "ai:0:credential_request",
          indicator: "credential_request" as const,
          category: "phishing" as const,
          provenance: "ai_inference" as const,
          explanation: "Visible OTP request in screenshot",
          source: null,
          subject: null,
          manipulation: null,
        },
      ],
      image: { status: "interpreted" as const, transcription: "Send your OTP.", provenance: "ai_inference" as const, limitation: "Unverified AI transcription." },
    }));

    const result = await runScan(
      scanRequestSchema.parse({
        input: { mode: "screenshot", image: { mimeType: "image/png", bytes: pngBytes }, exposure: "received" },
        consent: { gemini: true, safeBrowsing: false, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION },
      }),
      { gemini: { analyze: geminiAnalyze }, reputation: createSafeBrowsingProvider({ apiKey: () => undefined }) },
    );

    expect(result.assessment.scamDna).toHaveLength(1);
    expect(result.assessment.scamDna?.[0]).toMatchObject({
      tactic: "credential_harvesting",
      evidenceIds: ["ai:0:credential_request"],
      source: "gemini",
    });
    expect(geminiAnalyze).toHaveBeenCalledTimes(1);
  });

  it("renders Scam DNA detected tactics, empty state, and insufficient-evidence state accessibly", async () => {
    const insufficient = baseScanResponse("gpay tax smt");
    const { container, rerender } = render(createElement(ScanResults, { result: insufficient }));
    expect(screen.getByRole("heading", { name: "Scam DNA" })).toBeInTheDocument();
    expect(screen.getByText("Insufficient evidence to profile manipulation tactics.")).toBeInTheDocument();
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);

    const noIndicators = baseScanResponse("The college library will close at 5 pm on Friday.");
    noIndicators.assessment.risk = { ...noIndicators.assessment.risk, status: "no_indicators", severity: "low" };
    rerender(createElement(ScanResults, { result: noIndicators }));
    expect(screen.getByText(/No manipulation tactics were identified from the supported evidence/)).toBeInTheDocument();

    const phishing = baseScanResponse("Urgent: your account is suspended. Send your OTP immediately.");
    phishing.assessment.scamDna = formatTacticExplanations(
      mapIndicatorsToScamDna(phishing.assessment.evidence),
      phishing.assessment.evidence,
    ).map(({ tactic, explanation, evidenceExcerpts }) => ({
      tactic,
      evidenceIds: evidenceExcerpts.map(e => e.id),
      contextualExplanation: explanation,
      defensiveRecommendation: "Verify independently.",
      source: "deterministic" as const,
    }));
    rerender(createElement(ScanResults, { result: phishing }));
    expect(screen.getByText(/3 distinct tactics detected/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Urgency and time pressure" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fear and intimidation" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Credential harvesting" })).toBeInTheDocument();
  });

  it("populates scamDna through POST /api/scan in local-only mode and introduces no extra Gemini calls", async () => {
    const geminiAnalyze = vi.fn(async () => ({
      check: { provider: "gemini" as const, availability: "available" as const, status: "completed" as const, detail: "mock" },
      evidence: [],
    }));
    const reputation = createSafeBrowsingProvider({ apiKey: () => undefined });

    for (const content of [
      "Urgent: your account will be blocked. Send your OTP immediately.",
      "Congratulations! Guaranteed job offer. Pay a registration fee via bit.ly/job-fee.",
      "This is the CBI police. You face digital arrest; do not tell your family and pay immediately.",
    ]) {
      const req = new Request("http://localhost/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { mode: "text", content, exposure: "received" } }),
      });
      const res = await handleScanRequest(req, input => runScan(input, { gemini: { analyze: geminiAnalyze }, reputation }), () => () => undefined);
      expect(res.status).toBe(200);
      const body = scanResponseSchema.parse(await res.json());
      expect(body.assessment.scamDna && body.assessment.scamDna.length > 0).toBe(true);
    }
    expect(geminiAnalyze).not.toHaveBeenCalled();

    // With Gemini consent enabled once, Gemini is invoked exactly once (never a second Scam DNA call).
    const consentedReq = new Request("http://localhost/api/scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        input: { mode: "text", content: "You won a lottery prize! Visit https://bit.ly/win", exposure: "received" },
        consent: { gemini: true, safeBrowsing: false, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION },
      }),
    });
    const consentedRes = await handleScanRequest(
      consentedReq,
      input => runScan(input, { gemini: { analyze: geminiAnalyze }, reputation }),
      () => () => undefined,
    );
    expect(consentedRes.status).toBe(200);
    const consentedBody = scanResponseSchema.parse(await consentedRes.json());
    expect(consentedBody.assessment.scamDna?.map(e => e.tactic)).toEqual(
      expect.arrayContaining(["financial_temptation"]),
    );
    expect(consentedBody.assessment.scamDna?.map(e => e.tactic)).not.toContain("false_scarcity");
    expect(geminiAnalyze).toHaveBeenCalledTimes(1);
  });

  it("handles the exact UAT internship offer without false scarcity, preserves mixed provenance, and uses accurate reputation wording", async () => {
    const uatInput =
      "Congratulations! You have been selected for a software development internship with a monthly stipend of Rs. 45,000. Pay a refundable registration fee of Rs. 2,999 today to secure your position. Do not contact the company's official HR department.";
    const snippet = "monthly stipend of Rs. 45,000";
    const start = uatInput.indexOf(snippet);

    const geminiAnalyze = vi.fn(async () => ({
      check: { provider: "gemini" as const, availability: "available" as const, status: "completed" as const, detail: "mock" },
      evidence: [
        {
          id: "ai:0:unrealistic_reward",
          indicator: "unrealistic_reward" as const,
          category: "fake_reward" as const,
          provenance: "ai_inference" as const,
          explanation: "High stipend claim paired with upfront fee",
          source: { field: "content" as const, start, end: start + snippet.length, snippet },
          subject: null,
          manipulation: "greed" as const,
        },
      ],
    }));

    const result = await runScan(
      scanRequestSchema.parse({
        input: { mode: "text", content: uatInput, exposure: "received" },
        consent: { gemini: true, safeBrowsing: false, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION },
      }),
      { gemini: { analyze: geminiAnalyze }, reputation: createSafeBrowsingProvider({ apiKey: () => undefined }) },
    );

    const tactics = result.assessment.scamDna ?? [];
    expect(tactics.map(t => t.tactic)).not.toContain("false_scarcity");
    const financial = tactics.find(t => t.tactic === "financial_temptation");
    expect(financial?.source).toBe("mixed");
    expect(result.assessment.limitations.join(" ")).toContain("A lack of known reputation matches does not establish safety");
    expect(result.assessment.limitations.join(" ")).not.toContain("No known reputation match is proof of safety");

    render(createElement(ScanResults, { result }));
    expect(screen.getByText(/Mixed \(Deterministic rules \+ AI inference\)/)).toBeInTheDocument();
  });
});
