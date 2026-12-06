import { riskSchema, type ContextReview, type Evidence, type Indicator, type Risk } from "./contracts";
import { deduplicateEvidence } from "./evidence";

/** Correlated signals contribute only their group's maximum, never a sum. */
export const SIGNAL_POLICY: Record<Indicator, { weight: number; group: string; weak: boolean }> = {
  urgency: { weight: 10, group: "pressure", weak: true },
  threat: { weight: 25, group: "pressure", weak: false },
  credential_request: { weight: 45, group: "secrets", weak: false },
  payment_request: { weight: 30, group: "payment", weak: false },
  advance_fee: { weight: 40, group: "payment", weak: false },
  unrealistic_reward: { weight: 15, group: "offer", weak: true },
  authority_claim: { weight: 15, group: "identity", weak: true },
  remote_access: { weight: 45, group: "control", weak: false },
  avoid_verification: { weight: 25, group: "secrecy", weak: false },
  ip_host: { weight: 10, group: "url_structure", weak: true },
  userinfo: { weight: 20, group: "url_structure", weak: true },
  punycode: { weight: 10, group: "url_structure", weak: true },
  shortener: { weight: 5, group: "url_structure", weak: true },
  brand_impersonation: { weight: 20, group: "identity", weak: true },
  subdomain_pattern: { weight: 10, group: "url_structure", weak: true },
  url_structure: { weight: 5, group: "url_structure", weak: true },
  reputation_threat: { weight: 90, group: "reputation", weak: false },
};

export function scoreEvidence(items: readonly Evidence[], review?: ContextReview): Risk {
  const evidence = deduplicateEvidence(items).filter(e => e.provenance !== "unavailable");
  if (!evidence.length) {
    const reviewed = review?.status === "assessable" && review.source !== null && items.length === 0;
    return riskSchema.parse({ score: null, severity: reviewed ? "low" : "insufficient_evidence", status: reviewed ? "no_indicators" : "insufficient_evidence", methodology: "heuristic_indicator_index_v1", evidenceIds: [] });
  }
  const groups = new Map<string, number>();
  let hasStrong = false;
  let hasIndependent = false;
  for (const item of evidence) {
    const policy = SIGNAL_POLICY[item.indicator];
    const independent = item.provenance !== "ai_inference";
    hasStrong ||= !policy.weak && independent;
    hasIndependent ||= independent;
    const weight = item.provenance === "ai_inference" ? Math.min(15, policy.weight) : policy.weight;
    groups.set(policy.group, Math.max(groups.get(policy.group) ?? 0, weight));
  }
  const score = Math.min(hasStrong ? 100 : hasIndependent ? 49 : 29, [...groups.values()].reduce((a, b) => a + b, 0));
  return riskSchema.parse({ score, severity: score >= 80 ? "critical" : score >= 60 ? "high" : score >= 30 ? "moderate" : "low",
    status: "assessed", methodology: "heuristic_indicator_index_v1", evidenceIds: evidence.map(e => e.id) });
}
