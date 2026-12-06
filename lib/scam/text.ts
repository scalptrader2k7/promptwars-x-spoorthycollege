import type { Category, Evidence, Indicator, NormalizedInput } from "./contracts";

type Rule = { indicator: Indicator; category: Category; manipulation: Evidence["manipulation"]; patterns: RegExp[]; explanation: string };
const rules: Rule[] = [
  { indicator: "urgency", category: "phishing", manipulation: "time_pressure", patterns: [/\b(urgent|immediately|right now|within \d+ (minutes?|hours?)|today only)\b/i, /\b(verify|pay|send|click|update|transfer|act|share)\b/i], explanation: "A requested action is paired with time pressure." },
  { indicator: "threat", category: "impersonation", manipulation: "fear", patterns: [/\b(blocked|suspended|arrest|arrested|legal action|disconnected|frozen)\b/i, /\b(account|police|pay|verify|kyc|sim|you|your)\b/i], explanation: "A threat of account loss or punishment creates pressure to comply." },
  { indicator: "credential_request", category: "phishing", manipulation: null, patterns: [/\b(share|send|provide|enter|confirm|reply with|tell me)\b/i, /\b(otp|password|pin|verification code|card details|cvv)\b/i], explanation: "The message requests a secret or sensitive authentication information." },
  { indicator: "payment_request", category: "payment_fraud", manipulation: null, patterns: [/\b(pay|transfer|send|deposit)\b/i, /\b(upi|crypto|gift cards?|personal account|processing fee|registration fee|security deposit)\b/i], explanation: "A payment request uses a sensitive payment route or upfront fee." },
  { indicator: "advance_fee", category: "advance_fee", manipulation: "greed", patterns: [/\b(job|offer|loan|prize|reward|winnings|hired)\b/i, /\b(pay|deposit|send|transfer)\b/i, /\b(fee|deposit|upfront|first)\b/i], explanation: "An offer or benefit is conditional on an upfront payment." },
  { indicator: "unrealistic_reward", category: "fake_reward", manipulation: "greed", patterns: [/\b(won|winner|guaranteed|win|selected)\b/i, /\b(lottery|prize|reward|returns|cash|crore|million)\b/i], explanation: "A prize or guaranteed reward claim needs independent verification." },
  { indicator: "authority_claim", category: "impersonation", manipulation: "authority", patterns: [/\b(police|rbi|government|bank officer|customs|cbi)\b/i, /\b(pay|send|share|arrest|verify|transfer|investigation)\b/i], explanation: "An authority claim is coupled with a demand or investigation pressure; identity is unverified." },
  { indicator: "remote_access", category: "remote_access", manipulation: "technical_control", patterns: [/\b(install|download|open|enable)\b/i, /\b(anydesk|teamviewer|remote access|screen sharing|quick assist)\b/i], explanation: "A request to enable remote control could expose the device or accounts." },
  { indicator: "avoid_verification", category: "impersonation", manipulation: "secrecy", patterns: [/\b(do not|don't|never)\b/i, /\b(contact|call|tell|consult|verify with)\b/i, /\b(bank|police|family|anyone|support|hr|company|employer)\b/i], explanation: "The message discourages independent verification or seeking help." },
];

export function analyzeText(input: Pick<NormalizedInput, "content" | "context">): Evidence[] {
  const result: Evidence[] = [];
  for (const field of ["content", "context"] as const) {
    // Bounded clauses keep runtime linear and provenance exact even for transcripts.
    for (const match of input[field].matchAll(/[^.!?\n]{1,1000}(?:[.!?]|$)/g)) {
      const snippet = match[0];
      const start = match.index;
      for (const rule of rules) {
        if (!rule.patterns.every(p => p.test(snippet))) continue;
        // Scope negation to the requested action, rather than suppressing a whole transcript.
        if (rule.indicator !== "avoid_verification" && /\b(?:never|do not|don't|no need to|will not|won't)\s+(?:ever\s+)?(?:ask\s+(?:you\s+)?(?:to\s+)?|(?:you\s+)?(?:to\s+)?)?(?:share|send|provide|enter|pay|transfer|install|download|disclose|ask)\b/i.test(snippet)) continue;
        result.push({ id: `text:${field}:${start}:${rule.indicator}`, indicator: rule.indicator, category: rule.category,
          provenance: "deterministic_rule", explanation: rule.explanation,
          source: { field, start, end: start + snippet.length, snippet }, subject: null, manipulation: rule.manipulation });
      }
    }
  }
  return result;
}
