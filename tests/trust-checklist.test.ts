import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { ScanResults } from "../components/scanner/scan-results";
import { TrustChecklist } from "../components/scanner/trust-checklist";
import { assessmentSchema, trustChecklistItemSchema } from "../lib/scam/contracts";
import { formatTacticExplanations, mapIndicatorsToScamDna } from "../lib/scam/dna-mapping";
import { assessDeterministically } from "../lib/scam/engine";
import { scanRequestSchema, scanResponseSchema, type ScanResponse } from "../lib/scam/scan-contracts";
import { buildTrustChecklist } from "../lib/scam/trust-checklist";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";
import { runScan } from "../lib/server/scan";

function buildResponse(content: string, mode: "text" | "url" = "text"): ScanResponse {
  const input = mode === "url" ? { mode: "url" as const, url: content, exposure: "received" as const } : { mode: "text" as const, content, exposure: "received" as const };
  const base = assessDeterministically(input);
  const scamDna = formatTacticExplanations(mapIndicatorsToScamDna(base.evidence), base.evidence).map(({ tactic, explanation, evidenceExcerpts }) => ({
    tactic,
    evidenceIds: evidenceExcerpts.map(e => e.id),
    contextualExplanation: explanation,
    defensiveRecommendation: "Verify independently.",
    source: "deterministic" as const,
  }));
  const trustChecklist = buildTrustChecklist({ input: base.input, evidence: base.evidence, risk: base.risk, scamDna });
  return scanResponseSchema.parse({
    assessment: { ...base, scamDna, trustChecklist },
    imageAnalysis: { status: "not_requested", transcription: null, provenance: "ai_inference", limitation: "No image requested." },
    reputation: [],
    imageUrls: [],
    notices: [],
  });
}

describe("Interactive Trust Verification Checklist", () => {
  it("generates personalized, deduplicated checklists across all 8 required scenarios", () => {
    const bank = buildResponse("Urgent: your SBI bank KYC is blocked; send your OTP immediately via https://sbi-verify.example.com/login.");
    expect(bank.assessment.trustChecklist?.map(i => i.id)).toEqual(
      expect.arrayContaining(["verify_bank_official_app", "verify_credential_policy", "verify_url_domain"]),
    );

    const job = buildResponse("Guaranteed internship offer: pay a registration fee upfront.");
    expect(job.assessment.trustChecklist?.map(i => i.id)).toContain("verify_employer_careers");

    const gov = buildResponse("This is the CBI police regarding digital arrest; do not tell your family and pay immediately.");
    expect(gov.assessment.trustChecklist?.map(i => i.id)).toEqual(
      expect.arrayContaining(["verify_authority_directory", "verify_independent_contact"]),
    );
    expect(gov.assessment.trustChecklist?.map(i => i.id)).not.toContain("verify_remote_access");

    const remote = buildResponse("Install AnyDesk remote access tool to unblock your account.");
    expect(remote.assessment.trustChecklist?.map(i => i.id)).toContain("verify_remote_access");

    const invest = buildResponse("Guaranteed crypto returns! Transfer via UPI today only.");
    expect(invest.assessment.trustChecklist?.map(i => i.id)).toContain("verify_financial_entity");

    const shop = buildResponse("Won a massive discount voucher on your order! Pay processing fee at https://bit.ly/deal.");
    expect(shop.assessment.trustChecklist?.map(i => i.id)).toContain("verify_merchant_independently");

    const website = buildResponse("https://login.verify.secure.account.example.com/auth", "url");
    expect(website.assessment.trustChecklist?.map(i => i.id)).toContain("verify_url_domain");

    const ambiguous = buildResponse("gpay tax smt");
    expect(ambiguous.assessment.trustChecklist?.map(i => i.id)).toEqual(["verify_full_context", "verify_sender_independently"]);

    // Deduplication: repeated triggers never produce duplicate IDs, and all evidenceIds exist.
    const ids = bank.assessment.trustChecklist?.map(i => i.id) ?? [];
    expect(new Set(ids).size).toBe(ids.length);
    const validEvidenceIds = new Set(bank.assessment.evidence.map(e => e.id));
    for (const item of bank.assessment.trustChecklist ?? []) {
      expect(trustChecklistItemSchema.safeParse(item).success).toBe(true);
      expect(item.instruction).not.toContain("sbi-verify.example.com");
      for (const eid of item.evidenceIds) expect(validEvidenceIds.has(eid)).toBe(true);
    }
  });

  it("rejects trustChecklist items referencing nonexistent evidenceIds", () => {
    const base = assessDeterministically({ mode: "text", content: "Send your OTP immediately." });
    expect(
      assessmentSchema.safeParse({
        ...base,
        trustChecklist: [{ id: "bad", instruction: "Check", whyItMatters: "Matters", officialChannel: null, evidenceIds: ["missing-id"] }],
      }).success,
    ).toBe(false);
  });

  it("produces empty checklist for reviewed legitimate no-indicator content and works local-only without Gemini", async () => {
    const geminiAnalyze = vi.fn();
    const reputation = createSafeBrowsingProvider({ apiKey: () => undefined });

    const localResult = await runScan(
      scanRequestSchema.parse({ input: { mode: "text", content: "Urgent: your account will be blocked. Send your OTP immediately." } }),
      { gemini: { analyze: geminiAnalyze }, reputation },
    );
    expect(localResult.assessment.trustChecklist?.length).toBeGreaterThan(0);
    expect(geminiAnalyze).not.toHaveBeenCalled();

    const emptyLegit = buildTrustChecklist({
      input: { mode: "text", content: "The college library closes at 5 pm.", context: "", url: "", urls: [] },
      evidence: [],
      risk: { status: "no_indicators" },
      scamDna: [],
    });
    expect(emptyLegit).toEqual([]);
  });

  it("supports interactive completion, preserves risk score, resets on new scan, and passes axe-core", async () => {
    const user = userEvent.setup();
    const phishing = buildResponse("Urgent: your bank account will be blocked. Send your OTP immediately.");
    const originalScore = phishing.assessment.risk.score;

    const { container, rerender } = render(createElement(ScanResults, { result: phishing }));
    expect(screen.getByRole("heading", { name: "Trust verification checklist" })).toBeInTheDocument();
    expect(screen.getByText(/0 of \d+ verification checks? completed/)).toBeInTheDocument();
    expect((await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);

    const checkboxes = screen.getAllByRole("checkbox");
    for (const box of checkboxes) {
      await user.click(box);
      expect(box).toBeChecked();
    }
    expect(screen.getByText(`${checkboxes.length} of ${checkboxes.length} verification checks completed`)).toBeInTheDocument();
    expect(screen.getByText(`${originalScore} / 100`)).toBeInTheDocument();
    expect(screen.queryByText(/100%/)).not.toBeInTheDocument();

    // New scan resets checklist state automatically.
    const nextScan = buildResponse("Guaranteed internship offer: pay a registration fee upfront.");
    rerender(createElement(ScanResults, { result: nextScan }));
    expect(screen.getByText(/0 of \d+ verification checks? completed/)).toBeInTheDocument();
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).not.toBeChecked();
    }

    // Empty state for no_indicators
    render(createElement(TrustChecklist, { items: [], evidence: [] }));
    expect(screen.getByText(/No targeted verification checks were triggered/)).toBeInTheDocument();
  });

  it("scopes the exact UAT internship offer away from SEBI/RBI and remote-access advice", () => {
    const uatInput =
      "Congratulations! You have been selected for a software development internship with a monthly stipend of Rs. 45,000. Pay a refundable registration fee of Rs. 2,999 today to secure your position. Do not contact the company's official HR department.";
    const res = buildResponse(uatInput);
    const ids = res.assessment.trustChecklist?.map(item => item.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining(["verify_employer_careers", "verify_independent_contact"]));
    expect(ids).not.toContain("verify_financial_entity");
    expect(ids).not.toContain("verify_remote_access");
  });
});
