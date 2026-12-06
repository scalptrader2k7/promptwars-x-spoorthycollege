import type { Evidence, NormalizedInput, ProgressionTimeline, ScamDnaEvidence } from "./contracts";
import { recognizeConversation } from "./conversation";

const stages: Partial<Record<Evidence["indicator"], { stage: ProgressionTimeline["turns"][number]["observations"][number]["stage"]; recommendation: string; strong: boolean }>> = {
  urgency: { stage: "Urgency or intimidation", recommendation: "Pause before acting. Verify the claimed deadline through a known official channel.", strong: false },
  threat: { stage: "Urgency or intimidation", recommendation: "Pause and contact the claimed institution independently using published contact details.", strong: true },
  credential_request: { stage: "Credential request", recommendation: "Do not share passwords, OTPs or PINs. Contact the institution through its official app or a known number.", strong: true },
  payment_request: { stage: "Upfront payment request", recommendation: "Do not pay until you independently verify the recipient and fee through official channels.", strong: true },
  advance_fee: { stage: "Upfront payment request", recommendation: "Pause payment and verify the offer and fee through the organization's published contact details.", strong: true },
  unrealistic_reward: { stage: "Attractive offer", recommendation: "Verify the offer independently before providing money or personal information.", strong: false },
  authority_claim: { stage: "Authority claim", recommendation: "Verify the claimed identity using an independently found official directory.", strong: false },
  avoid_verification: { stage: "Suppression of independent verification", recommendation: "Disengage from pressure to keep this secret. Contact the organization or a trusted person independently.", strong: true },
  remote_access: { stage: "Remote access request", recommendation: "Do not enable remote control. Contact official support independently.", strong: true },
};

/** A local projection of existing findings; never scores, predicts or calls a provider. */
export function buildProgressionTimeline(input: NormalizedInput, evidence: readonly Evidence[], dna: readonly ScamDnaEvidence[] = []): ProgressionTimeline {
  const empty = { turns: [], checkpoints: [], earliestDangerCheckpointId: null };
  if (input.mode !== "text") return { ...empty, status: "not_applicable" };
  const recognized = recognizeConversation(input.content);
  if (!recognized.length) return { ...empty, status: /\n/u.test(input.content) ? "insufficient_structure" : "not_applicable" };
  const checkpoints: ProgressionTimeline["checkpoints"] = [];
  const turns = recognized.map(turn => {
    const supporting = evidence.filter(e => e.source?.field === "content" && e.source.start >= turn.start && e.source.end <= turn.end && input.content.slice(e.source.start, e.source.end) === e.source.snippet)
      .sort((a, b) => a.source!.start - b.source!.start);
    const observations: ProgressionTimeline["turns"][number]["observations"] = [];
    for (const item of supporting) {
      const definition = stages[item.indicator];
      if (!definition || !item.source) continue;
      // Generic sensitive-route payment findings are not necessarily upfront fees.
      if (item.indicator === "payment_request" && !/\b(fee|deposit|upfront|first)\b/iu.test(item.source.snippet)) continue;
      observations.push({ stage: definition.stage, evidenceIds: [item.id], quotation: item.source.snippet, explanation: item.explanation });
      checkpoints.push({ id: `checkpoint:${turn.order}:${checkpoints.length + 1}`, turnId: turn.id, evidenceIds: [item.id], quotation: item.source.snippet, explanation: item.explanation, recommendation: definition.recommendation, strength: definition.strong ? "strong" : "pause" });
    }
    return { ...turn, observations, tactics: dna.filter(d => d.evidenceIds.some(id => observations.some(o => o.evidenceIds.includes(id)))).map(d => d.tactic) };
  });
  return { status: checkpoints.length ? "available" : "insufficient_evidence", turns, checkpoints, earliestDangerCheckpointId: checkpoints.find(c => c.strength === "strong")?.id ?? null };
}
