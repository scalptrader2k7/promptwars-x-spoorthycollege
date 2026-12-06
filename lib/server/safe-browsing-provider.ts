import "server-only";
import { z } from "zod";
import type { UrlReputationProvider } from "../scam/providers";
import type { ReputationResult } from "../scam/scan-contracts";
import { readBoundedBody } from "../bounded-body";
import { isSensitiveDestination, urlHashes } from "./safe-browsing-url";
import { providerCheck, safeProviderError, TIMEOUTS, withDeadline } from "./provider-utils";
import { markLiveVerified } from "./readiness";
import { decodeSearchHashesResponse, MAX_REPUTATION_RESPONSE_BYTES } from "./safe-browsing-protobuf";

const responseSchema = z.object({
  cacheDuration: z.string().max(30).regex(/^\d+(?:\.\d{1,9})?s$/)
    .refine(s => /^\d+(?:\.\d{1,9})?s$/.test(s) && BigInt(s.slice(0, -1).split(".")[0]!) <= 315_576_000_000n, "Invalid protobuf Duration range"),
  fullHashes: z.array(z.object({
    fullHash: z.string().length(44).refine(s => /^[A-Za-z0-9+/]{43}=$/.test(s) && Buffer.from(s, "base64").length === 32 && Buffer.from(s, "base64").toString("base64") === s),
    fullHashDetails: z.array(z.object({ threatType: z.string().max(100), attributes: z.array(z.string().max(100)).max(20).default([]) })).max(20).default([]),
  })).max(2_000).default([]),
});
const THREATS = new Set(["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"]);
type HashEntry = z.infer<typeof responseSchema>["fullHashes"][number];
type CacheEntry = { entries: HashEntry[]; checkedAt: number; expires: number };
export const MAX_REPUTATION_URLS = 5;

export function createSafeBrowsingProvider(options: { apiKey?: () => string | undefined; enabled?: () => boolean; fetch?: typeof fetch; now?: () => number; timeoutMs?: number } = {}): UrlReputationProvider {
  const cache = new Map<string, CacheEntry>(); // Hash prefixes/full hashes only; never raw URLs or content.
  const now = options.now ?? Date.now;
  const fetcher = options.fetch ?? fetch;
  return {
    async check(submitted) {
      const urls = [...new Set(submitted)].slice(0, MAX_REPUTATION_URLS);
      const key = options.apiKey ? options.apiKey() : process.env.SAFE_BROWSING_API_KEY;
      const enabled = options.enabled?.() ?? process.env.SAFE_BROWSING_ENABLED === "true";
      const result = (url: string, status: ReputationResult["status"], threatTypes: ReputationResult["threatTypes"] = [], checkedAt: number | null = null, validUntil: number | null = null) => ({ url, status, evidence: [], threatTypes, checkedAt, validUntil });
      if (!key || !enabled) return { check: { ...providerCheck("safe_browsing", !key ? "Safe Browsing credentials are unconfigured." : "Safe Browsing is disabled by server configuration. Enabling requires non-commercial use, the required disclosures and SAFE_BROWSING_ENABLED=true.", false, "not_assessed"), availability: key ? "disabled" as const : "not_configured" as const }, results: urls.map(u => result(u, "not_assessed")) };
      const hashes = new Map<string, ReturnType<typeof urlHashes>>();
      for (const url of urls) if (!isSensitiveDestination(url)) {
        const values = urlHashes(url);
        if (values.length) hashes.set(url, values);
      }
      const prefixes = [...new Set([...hashes.values()].flatMap(h => h.map(x => x.prefix)))];
      if (!prefixes.length) return { check: providerCheck("safe_browsing", "No eligible public URLs; sensitive or unsupported destinations were not sent.", true, "not_assessed"), results: urls.map(u => result(u, "not_assessed")) };
      try {
        const start = now();
        for (const [prefix, entry] of cache) if (entry.expires <= start) cache.delete(prefix);
        const missing = prefixes.filter(p => !cache.has(p));
        const current = new Map(prefixes.filter(p => cache.has(p)).map(p => [p, cache.get(p)!]));
        if (missing.length) {
          const response = await withDeadline(async signal => {
            const endpoint = new URL("https://safebrowsing.googleapis.com/v5/hashes:search");
            for (const prefix of missing) endpoint.searchParams.append("hashPrefixes", prefix);
            const reply = await fetcher(endpoint, { method: "GET", headers: { "x-goog-api-key": key }, redirect: "error", cache: "no-store", signal });
            if (!reply.ok) throw { status: reply.status };
            const mediaType = reply.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
            if (!["application/json", "application/x-protobuf", "application/protobuf"].includes(mediaType ?? "")) throw new Error("invalid_provider_media_type");
            const bytes = await readBoundedBody(reply, MAX_REPUTATION_RESPONSE_BYTES, options.timeoutMs ?? TIMEOUTS.safeBrowsing);
            return responseSchema.parse(mediaType === "application/json"
              ? JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
              : decodeSearchHashesResponse(bytes));
          }, options.timeoutMs ?? TIMEOUTS.safeBrowsing);
          const checkedAt = now();
          // Millisecond API deadlines must never round fractional nanoseconds into extra freshness.
          const duration = Math.floor(Math.min(Number(response.cacheDuration.slice(0, -1)) * 1_000, 30 * 60_000));
          if (!Number.isFinite(duration)) throw new Error("invalid_cache_duration");
          const requested = new Set(missing);
          for (const entry of response.fullHashes) if (!requested.has(Buffer.from(entry.fullHash, "base64").subarray(0, 4).toString("base64"))) throw new Error("unrequested_hash");
          if (!options.fetch && !options.apiKey) markLiveVerified("safe_browsing");
          for (const prefix of missing) {
            const entry = { entries: response.fullHashes.filter(h => Buffer.from(h.fullHash, "base64").subarray(0, 4).toString("base64") === prefix), checkedAt, expires: checkedAt + duration };
            current.set(prefix, entry);
            if (duration > 0) cache.set(prefix, entry); // Negative results are cached too.
          }
          while (cache.size > 5_000) cache.delete(cache.keys().next().value!);
          let cachedHashes = [...cache.values()].reduce((sum, item) => sum + item.entries.length, 0);
          while (cachedHashes > 10_000) {
            const oldest = cache.keys().next().value!;
            cachedHashes -= cache.get(oldest)!.entries.length;
            cache.delete(oldest);
          }
        }
        const results = urls.map(url => {
          const candidates = hashes.get(url);
          if (!candidates) return result(url, "not_assessed");
          const types = new Set<ReputationResult["threatTypes"][number]>();
          const entries = candidates.map(h => current.get(h.prefix)!);
          if (entries.some(e => e.expires < now())) return result(url, "provider_unavailable");
          for (const hash of candidates) for (const match of current.get(hash.prefix)!.entries) {
            if (match.fullHash !== hash.full) continue; // A 4-byte collision is NOT a threat match.
            for (const detail of match.fullHashDetails) {
              // Unknown attributes, CANARY and FRAME_ONLY cannot support top-level enforcement.
              if (THREATS.has(detail.threatType) && detail.attributes.length === 0) types.add(detail.threatType as ReputationResult["threatTypes"][number]);
            }
          }
          return result(url, types.size ? "threat_match" : "no_known_match", [...types].sort(), Math.min(...entries.map(e => e.checkedAt)), Math.min(...entries.map(e => e.expires)));
        });
        const failed = results.some(r => r.status === "provider_unavailable");
        return { check: providerCheck("safe_browsing", failed ? "Some reputation data expired before use." : "Google hash-prefix lookup completed; exact full hashes verified. No known match does not establish safety.", true,
          failed ? "provider_unavailable" : results.some(r => r.status === "threat_match") ? "threat_match" : "no_known_match"), results };
      } catch (error) {
        return { check: providerCheck("safe_browsing", safeProviderError(error)), results: urls.map(url => result(url, hashes.has(url) ? "provider_unavailable" : "not_assessed")) };
      }
    },
  };
}
export const safeBrowsingProvider = createSafeBrowsingProvider();
