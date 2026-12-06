import type {
  Evidence,
  NormalizedInput,
  Risk,
  ScamDnaEvidence,
  TrustChecklistItem,
} from "./contracts";

const URL_INDICATORS = new Set<Evidence["indicator"]>([
  "ip_host",
  "userinfo",
  "punycode",
  "shortener",
  "subdomain_pattern",
  "url_structure",
  "reputation_threat",
]);

function matchingIds(
  evidence: readonly Evidence[],
  predicate: (item: Evidence) => boolean,
): string[] {
  return evidence.filter(predicate).map(item => item.id).slice(0, 20);
}

/**
 * Deterministically builds an evidence-driven, interactive trust verification
 * checklist. Never invokes Gemini, never links submitted URLs or numbers, and
 * never modifies the underlying risk score or implies safety.
 */
export function buildTrustChecklist(params: {
  input: Pick<NormalizedInput, "mode" | "content" | "context" | "url" | "urls">;
  evidence: readonly Evidence[];
  risk: Pick<Risk, "status">;
  scamDna?: readonly ScamDnaEvidence[];
}): TrustChecklistItem[] {
  const { input, evidence, risk, scamDna = [] } = params;
  const items: TrustChecklistItem[] = [];
  const seen = new Set<string>();

  const add = (item: TrustChecklistItem) => {
    if (items.length >= 12 || seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };

  const hasIndicator = (indicator: Evidence["indicator"]) =>
    evidence.some(e => e.indicator === indicator);
  const hasCategory = (category: Evidence["category"]) =>
    evidence.some(e => e.category === category);
  const hasTactic = (tactic: ScamDnaEvidence["tactic"]) =>
    scamDna.some(entry => entry.tactic === tactic);

  const combinedText = `${input.content} ${input.context} ${input.url}`;
  const mentionsBanking = /\b(bank|kyc|sbi|hdfc|icici|upi|account|debit|credit)\b/i.test(combinedText);
  const mentionsEmployment = /\b(job|internship|offer|hr|recruitment|position|hired|stipend)\b/i.test(combinedText);
  const mentionsGovOrArrest = /\b(police|cbi|rbi|customs|government|digital arrest|court|warrant)\b/i.test(combinedText);
  const mentionsInvestmentOrPrize = /\b(invest(?:ment)?|trading|stock|crypto|bitcoin|return|profit|loan|lottery|prize|winner|jackpot)\b/i.test(combinedText);
  const mentionsShopping = /\b(order|parcel|delivery|discount|sale|shop|store|refund|voucher)\b/i.test(combinedText);

  // 1. Banking / KYC phishing
  if (
    (hasCategory("phishing") || hasIndicator("brand_impersonation") || hasTactic("authority_impersonation")) &&
    mentionsBanking
  ) {
    add({
      id: "verify_bank_official_app",
      instruction: "Open your bank's official mobile app or type its known website address yourself rather than using any link or number in the message.",
      whyItMatters: "Banking and KYC phishing uses urgent warnings to steer you to lookalike sites or fraudulent helplines.",
      officialChannel: "Official banking app or helpline printed on your bank card",
      evidenceIds: matchingIds(evidence, e => e.category === "phishing" || e.indicator === "brand_impersonation" || e.indicator === "urgency"),
    });
  }

  // 2. Credential harvesting
  if (hasIndicator("credential_request") || hasTactic("credential_harvesting")) {
    add({
      id: "verify_credential_policy",
      instruction: "Confirm independently that no legitimate support team is asking you to share an OTP, PIN, CVV, or password.",
      whyItMatters: "Authentication codes and passwords authorize account access and transactions; legitimate staff never ask for them.",
      officialChannel: "Official institution support portal",
      evidenceIds: matchingIds(evidence, e => e.indicator === "credential_request"),
    });
  }

  // 3. Fake employment / internship offers
  if (hasIndicator("advance_fee") || hasTactic("advance_fee_manipulation") || (hasIndicator("payment_request") && mentionsEmployment)) {
    add({
      id: "verify_employer_careers",
      instruction: "Check the organization's official careers page via a fresh search and verify that no upfront registration, training, or deposit fee is required.",
      whyItMatters: "Fake job and internship scams impersonate known employers and demand upfront payments before disappearing.",
      officialChannel: "Official company careers website",
      evidenceIds: matchingIds(evidence, e => e.indicator === "advance_fee" || e.indicator === "payment_request"),
    });
  }

  // 4. Government impersonation & digital arrest
  if (
    hasIndicator("authority_claim") ||
    hasTactic("authority_impersonation") ||
    (mentionsGovOrArrest && (hasCategory("impersonation") || hasIndicator("threat")))
  ) {
    add({
      id: "verify_authority_directory",
      instruction: "Verify any police, CBI, RBI, customs, or government claim through an official public directory or local station before responding.",
      whyItMatters: "Digital-arrest and authority scams use fear and isolation to force compliance without independent checks.",
      officialChannel: "Official government directory or local police station",
      evidenceIds: matchingIds(evidence, e => e.indicator === "authority_claim" || e.indicator === "threat" || e.indicator === "avoid_verification"),
    });
  }

  // 5. Investment / loan / prize fraud (strictly scoped away from employment/internship offers)
  if (hasCategory("fake_reward") || hasIndicator("unrealistic_reward") || (mentionsInvestmentOrPrize && (hasCategory("payment_fraud") || hasTactic("financial_temptation")))) {
    add({
      id: "verify_financial_entity",
      instruction: "Independently verify any investment, loan, or prize claim on an official regulator or brand portal before sending money.",
      whyItMatters: "Financial scams pair promised returns or prizes with irreversible UPI, crypto, or gift-card payments.",
      officialChannel: "Official regulator (SEBI/RBI) or verified brand website",
      evidenceIds: matchingIds(evidence, e => e.category === "payment_fraud" || e.category === "fake_reward" || e.indicator === "payment_request" || e.indicator === "unrealistic_reward"),
    });
  }

  // 6. Suspicious shopping / offers
  if (mentionsShopping && (evidence.length > 0 || input.urls.length > 0)) {
    add({
      id: "verify_merchant_independently",
      instruction: "Search the seller or offer name independently with terms like 'reviews' or 'complaint' and check the official brand store.",
      whyItMatters: "Fake shopping offers use steep discounts and shortened links to hide disposable or impersonated storefronts.",
      officialChannel: "Official brand store or independent search",
      evidenceIds: matchingIds(evidence, e => e.indicator === "shortener" || e.indicator === "unrealistic_reward" || e.indicator === "payment_request"),
    });
  }

  // 7a. Remote access (only when remote-access software is requested)
  if (hasIndicator("remote_access") || hasTactic("secrecy_isolation")) {
    add({
      id: "verify_remote_access",
      instruction: "Refuse any request to install screen-sharing or remote-access software (such as AnyDesk or TeamViewer).",
      whyItMatters: "Remote-access tools give an attacker direct control over banking apps, OTP notifications, and personal accounts.",
      officialChannel: "Official support helpline (without screen sharing)",
      evidenceIds: matchingIds(evidence, e => e.indicator === "remote_access"),
    });
  }

  // 7b. Verification avoidance / isolation
  if (hasIndicator("avoid_verification") || hasTactic("discouragement_of_independent_verification")) {
    add({
      id: "verify_independent_contact",
      instruction: "Contact the claimed organization or a trusted person independently through an official channel; do not follow instructions to avoid verification.",
      whyItMatters: "Discouraging independent contact prevents you from confirming whether the message is genuine.",
      officialChannel: "Official organization directory or trusted contact",
      evidenceIds: matchingIds(evidence, e => e.indicator === "avoid_verification"),
    });
  }

  // 8. Suspicious websites / URLs
  if (input.mode === "url" || input.urls.length > 0 || evidence.some(e => URL_INDICATORS.has(e.indicator))) {
    add({
      id: "verify_url_domain",
      instruction: "Inspect the exact root domain (after '@' and before the first '/') without opening the link, and navigate only via a trusted bookmark.",
      whyItMatters: "URL shorteners, '@' userinfo, punycode, IP hosts, and layered subdomains can disguise the true destination.",
      officialChannel: "Saved official bookmark or fresh search",
      evidenceIds: matchingIds(evidence, e => URL_INDICATORS.has(e.indicator) || e.indicator === "brand_impersonation"),
    });
  }

  // 9. Ambiguous / insufficient-evidence communications (only when no stronger items or risk is insufficient_evidence)
  if (risk.status === "insufficient_evidence" && items.length === 0) {
    add({
      id: "verify_full_context",
      instruction: "Obtain the complete original message, sender address, and context before taking any action.",
      whyItMatters: "Short, ambiguous, or unreviewed excerpts do not provide enough information to assess scam risk.",
      officialChannel: null,
      evidenceIds: [],
    });
    add({
      id: "verify_sender_independently",
      instruction: "Confirm the sender through a previously saved number or official app rather than replying to the message.",
      whyItMatters: "Sender display names can be spoofed, and missing indicators do not establish safety.",
      officialChannel: "Saved contact or official institution app",
      evidenceIds: [],
    });
  }

  return items;
}
