import type { Evidence, ScamDnaTactic, ScamDnaTacticDetails, ScamDnaTacticCategory } from "./contracts";
import { scamDnaTaxonomy } from "./contracts";

const SCARCITY_SIGNAL =
  /\b(only \d+ (?:spots?|seats?|slots?|left)|limited (?:spots?|seats?|slots?|time|offer)|offer ends|last chance|expires? (?:today|tonight|soon)|hurry|before (?:it'?s|they) gone|scarce|scarcity)\b/i;

/**
 * Single source of truth mapping validated evidence indicators to Scam DNA tactics.
 * No additional Gemini API request is introduced; all tactics derive from already-validated evidence.
 */
export const INDICATOR_TO_TACTICS: Partial<Record<Evidence["indicator"], readonly ScamDnaTactic[]>> = {
  urgency: ["urgency"],
  threat: ["fear"],
  credential_request: ["credential_harvesting"],
  payment_request: ["financial_temptation"],
  advance_fee: ["advance_fee_manipulation"],
  unrealistic_reward: ["financial_temptation"],
  authority_claim: ["authority_impersonation"],
  remote_access: ["secrecy_isolation"],
  avoid_verification: ["discouragement_of_independent_verification"],
  brand_impersonation: ["authority_impersonation"],
};

function tacticsForEvidence(item: Evidence): ScamDnaTactic[] {
  const mapped = [...(INDICATOR_TO_TACTICS[item.indicator] ?? [])];
  const text = `${item.source?.snippet ?? ""} ${item.explanation}`;
  if (SCARCITY_SIGNAL.test(text)) {
    mapped.push("false_scarcity");
  }
  return mapped;
}

export function mapIndicatorsToScamDna(evidence: readonly Evidence[]): ScamDnaTactic[] {
  const detected = new Set<ScamDnaTactic>();
  for (const item of evidence) {
    for (const tactic of tacticsForEvidence(item)) {
      detected.add(tactic);
    }
  }
  return Array.from(detected);
}

export function getTacticDetails(tactic: ScamDnaTactic): ScamDnaTacticDetails | undefined {
  return scamDnaTaxonomy[tactic];
}

function boundedText(value: string, maxLength = 500): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 3)}...`;
}

/**
 * Formats bounded, evidence-linked explanations for each detected Scam DNA tactic.
 */
export function formatTacticExplanations(
  tactics: readonly ScamDnaTactic[],
  evidence: readonly Evidence[],
): { tactic: ScamDnaTactic; explanation: string; evidenceExcerpts: Evidence[] }[] {
  const results: { tactic: ScamDnaTactic; explanation: string; evidenceExcerpts: Evidence[] }[] = [];

  for (const tactic of tactics) {
    const details = getTacticDetails(tactic);
    if (!details) continue;

    const supportingEvidence = evidence.filter(item => tacticsForEvidence(item).includes(tactic));
    if (supportingEvidence.length === 0) continue;

    const uniqueExplanations = [...new Set(supportingEvidence.map(item => item.explanation))];
    const explanation = boundedText(
      `${details.definition} Supporting evidence: ${uniqueExplanations.join("; ")}`,
    );

    results.push({
      tactic,
      explanation,
      evidenceExcerpts: supportingEvidence.slice(0, 20),
    });
  }

  return results;
}

export type { ScamDnaTactic, ScamDnaTacticDetails, ScamDnaTacticCategory };
