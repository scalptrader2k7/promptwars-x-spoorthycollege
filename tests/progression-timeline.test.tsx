import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { assessmentSchema, type Evidence } from "../lib/scam/contracts";
import { recognizeConversation } from "../lib/scam/conversation";
import { assessDeterministically } from "../lib/scam/engine";
import { buildProgressionTimeline } from "../lib/scam/progression";
import { scanRequestSchema } from "../lib/scam/scan-contracts";
import { runScan } from "../lib/server/scan";
import { ProgressionTimeline } from "../components/scanner/progression-timeline";

import { SCENARIO } from "./fixtures/progression";

function project(content: string) {
  const base = assessDeterministically({ mode: "text", content });
  return { ...base, progressionTimeline: buildProgressionTimeline(base.input, base.evidence) };
}
function mocks() { return { gemini: { analyze: vi.fn() }, reputation: { check: vi.fn() } }; }

describe("conversation recognition", () => {
  it("recognizes exact speaker-labelled scenario without inventing labels or timestamps", () => {
    const turns = recognizeConversation(SCENARIO);
    expect(turns).toHaveLength(7);
    expect(turns.map(t => t.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(turns.map(t => t.speaker)).toEqual(["Recruiter", "Student", "Recruiter", "Student", "Recruiter", "Student", "Recruiter"]);
    expect(turns.every(t => t.timestamp === null)).toBe(true);
    expect(turns.map(t => SCENARIO.slice(t.start, t.end)).join("")).toBe(SCENARIO);
  });
  it.each([
    "[06/12/2026, 10:00] Seller: Hello\n[06/12/2026, 10:01] Customer: Thanks",
    "06/12/2026, 10:00 - Seller: Hello\n06/12/2026, 10:01 - Customer: Thanks",
  ])("recognizes WhatsApp export and keeps literal timestamps: %s", content => {
    const turns = recognizeConversation(content);
    expect(turns.map(t => t.speaker)).toEqual(["Seller", "Customer"]);
    expect(turns[0]!.timestamp).toBe("06/12/2026, 10:00");
  });
  it("preserves multiline messages, CRLF, Unicode and original ordering", () => {
    const content = "क: Hello 😀\r\nMore information.\r\nCustomer: Thank you.\r\nक: Bye.";
    const turns = recognizeConversation(content);
    expect(turns).toHaveLength(3);
    expect(content.slice(turns[0]!.start, turns[0]!.end)).toContain("More information.");
    expect(turns.map(t => content.slice(t.start, t.end)).join("")).toBe(content);
  });
  it.each(["Hello\nHow are you?", "Note: hello\nWarning: hurry", "A: Hello\n[10:00] B: Thanks", "A: Hello\nA: Again", "A: Hello", "Preamble\nA: Hello\nB: Hi", "[yesterday] A: Hello\n[yesterday] B: Hi"])("rejects ambiguous boundaries: %s", content => {
    expect(recognizeConversation(content)).toEqual([]);
  });
});

describe("grounded progression", () => {
  it("integrates the exact scenario locally with turn 5 as earliest danger and unchanged risk", async () => {
    const providers = mocks();
    const response = await runScan(scanRequestSchema.parse({ input: { mode: "text", content: SCENARIO } }), providers);
    const timeline = response.assessment.progressionTimeline!;
    expect(timeline.status).toBe("available");
    expect(timeline.turns).toHaveLength(7);
    expect(timeline.checkpoints.find(c => c.id === timeline.earliestDangerCheckpointId)?.turnId).toBe("turn:5");
    expect(timeline.turns.slice(0, 4).every(t => !t.observations.length)).toBe(true);
    expect(timeline.turns[6]!.observations).toEqual([]);
    expect(response.assessment.risk).toEqual(assessDeterministically({ mode: "text", content: SCENARIO }).risk);
    expect(providers.gemini.analyze).not.toHaveBeenCalled();
    expect(providers.reputation.check).not.toHaveBeenCalled();
    for (const checkpoint of timeline.checkpoints) {
      const evidence = response.assessment.evidence.find(e => e.id === checkpoint.evidenceIds[0]!)!;
      expect(checkpoint.quotation).toBe(evidence.source?.snippet);
      expect(checkpoint.recommendation.length).toBeGreaterThan(0);
    }
  });
  it("associates multiple findings and tactics with the same turn", async () => {
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "text", content: "Agent: Send your OTP immediately.\nCustomer: Why?" } }), mocks());
    const timeline = result.assessment.progressionTimeline!;
    expect(timeline.turns[0]!.observations).toHaveLength(2);
    expect(timeline.turns[0]!.tactics).toEqual(expect.arrayContaining(["urgency", "credential_harvesting"]));
    expect(timeline.checkpoints.find(c => c.id === timeline.earliestDangerCheckpointId)?.evidenceIds[0]).toContain("credential_request");
  });
  it("does not turn an earlier mild signal into a strong danger checkpoint", () => {
    const { progressionTimeline: t } = project("Agent: Verify immediately.\nCustomer: Why?\nAgent: Send your password.");
    expect(t.checkpoints[0]!.strength).toBe("pause");
    expect(t.checkpoints.find(c => c.id === t.earliestDangerCheckpointId)?.turnId).toBe("turn:3");
  });
  it("keeps legitimate conversation free of invented stages and checkpoints", () => {
    const { progressionTimeline: t } = project("Recruiter: Interview is on Monday.\nStudent: Thank you.\nRecruiter: Never share your password.");
    expect(t.status).toBe("insufficient_evidence");
    expect(t.checkpoints).toEqual([]);
    expect(t.turns.every(turn => turn.observations.length === 0)).toBe(true);
    expect(t.earliestDangerCheckpointId).toBeNull();
  });
  it("uses explicit unavailable and not-applicable states", () => {
    expect(project("Hello\nPlease respond").progressionTimeline.status).toBe("insufficient_structure");
    expect(project("Send your OTP immediately.").progressionTimeline.status).toBe("not_applicable");
    const url = assessDeterministically({ mode: "url", url: "https://example.com" });
    expect(buildProgressionTimeline(url.input, url.evidence).status).toBe("not_applicable");
  });
  it("does not associate null, non-content, cross-turn or ungrounded sources", () => {
    const base = project("A: Send your password.\nB: Why?");
    const item = base.evidence[0]!;
    const invalid: Evidence[] = [
      { ...item, source: null },
      { ...item, source: { ...item.source!, field: "context" } },
      { ...item, source: { ...item.source!, start: 0, end: base.input.content.length, snippet: base.input.content } },
      { ...item, source: { ...item.source!, snippet: "fabricated" } },
    ];
    expect(buildProgressionTimeline(base.input, invalid).checkpoints).toEqual([]);
  });
  it("handles provider failure with one consented request and retained local timeline", async () => {
    const providers = mocks();
    providers.gemini.analyze.mockRejectedValue(new Error("offline"));
    const response = await runScan(scanRequestSchema.parse({ input: { mode: "text", content: SCENARIO }, consent: { gemini: true, reviewedNonSensitive: true, disclosureVersion: "2026-12-06" } }), providers);
    expect(providers.gemini.analyze).toHaveBeenCalledTimes(1);
    expect(response.assessment.progressionTimeline?.status).toBe("available");
    expect(response.assessment.risk).toEqual(project(SCENARIO).risk);
  });
  it("reuses a grounded provider suppression finding without another request", async () => {
    const base = project(SCENARIO);
    const quote = "No. This is confidential. Complete the payment immediately.";
    const start = SCENARIO.indexOf(quote);
    const providers = mocks();
    providers.gemini.analyze.mockResolvedValue({
      check: { provider: "gemini", availability: "available", status: "completed", detail: "Synthetic fixture." },
      evidence: [{ id: "ai:suppression", indicator: "avoid_verification", category: "impersonation", provenance: "ai_inference", source: { field: "content", start, end: start + quote.length, snippet: quote }, subject: null, manipulation: "secrecy", explanation: "The reply rejects the student's request to verify with HR." }],
    });
    const response = await runScan(scanRequestSchema.parse({ input: { mode: "text", content: SCENARIO }, consent: { gemini: true, reviewedNonSensitive: true, disclosureVersion: "2026-12-06" } }), providers);
    expect(providers.gemini.analyze).toHaveBeenCalledTimes(1);
    expect(response.assessment.progressionTimeline?.turns[6]!.observations[0]!.stage).toBe("Suppression of independent verification");
    expect(response.assessment.progressionTimeline?.turns[0]!.observations).toEqual([]);
    expect(base.progressionTimeline.turns[6]!.observations).toEqual([]);
  });
  it.each(["turn", "evidence", "quote", "order", "earliest", "stage", "tactic", "offset"])("rejects fabricated %s in the response contract", mutation => {
    const base = project("Agent: Send your OTP immediately.\nCustomer: Why?");
    const t = base.progressionTimeline;
    if (mutation === "turn") t.checkpoints[0]!.turnId = "turn:99";
    if (mutation === "evidence") t.checkpoints[0]!.evidenceIds = ["missing"];
    if (mutation === "quote") t.checkpoints[0]!.quotation = "invented";
    if (mutation === "order") t.turns.reverse();
    if (mutation === "earliest") t.earliestDangerCheckpointId = "checkpoint:missing";
    if (mutation === "stage") t.turns[1]!.observations = t.turns[0]!.observations;
    if (mutation === "tactic") t.turns[1]!.tactics = ["fear"];
    if (mutation === "offset") t.turns[0]!.end++;
    expect(assessmentSchema.safeParse(base).success).toBe(false);
  });
  it("renders ordered turns and text-labelled checkpoints without rendering active markup", () => {
    render(createElement(ProgressionTimeline, { assessment: project("Agent: Send your OTP immediately.\nCustomer: <script>alert(1)</script>") }));
    expect(screen.getByRole("list", { name: "Conversation turns" }).children).toHaveLength(2);
    expect(screen.getByText("Earliest strong danger checkpoint")).toBeInTheDocument();
    expect(screen.getByText(/Conversation context:/)).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
  });
  it("hides single-message timeline and keeps unavailable states compact", () => {
    const { container, rerender } = render(createElement(ProgressionTimeline, { assessment: project("Hello") }));
    expect(container).toBeEmptyDOMElement();
    rerender(createElement(ProgressionTimeline, { assessment: project("Hello\nHi") }));
    expect(screen.getByText(/Timeline unavailable:/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
