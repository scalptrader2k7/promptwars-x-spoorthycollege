import type { Evidence, NormalizedInput, ProviderCheck } from "./contracts";
import type { ContextResult, ReputationResponse } from "./scan-contracts";

/** Optional fields extend the Phase 2 ports without breaking existing injected providers. */
export interface ContextAnalysisProvider {
  analyze(input: NormalizedInput, image?: { mimeType: "image/png" | "image/jpeg" | "image/webp"; bytes: Uint8Array }): Promise<{
    check: ProviderCheck;
    evidence: Evidence[];
    image?: ContextResult["image"];
    limitations?: string[];
    contextReview?: ContextResult["contextReview"];
  }>;
}

export interface UrlReputationProvider {
  check(urls: readonly string[]): Promise<{
    check: ProviderCheck;
    results: Array<{ url: string; status: "no_known_match" | "threat_match" | "not_assessed" | "provider_unavailable"; evidence: Evidence[];
      threatTypes?: ReputationResponse["results"][number]["threatTypes"]; checkedAt?: number | null; validUntil?: number | null }>;
  }>;
}
