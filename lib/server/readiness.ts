import "server-only";

type Provider = "gemini" | "safe_browsing";
const verified = new Map<Provider, number>();
/** Set only after a validated real (not injected/mock) API response in this instance. */
export function markLiveVerified(provider: Provider) { verified.set(provider, Date.now()); }
export function providerReadiness(provider: Provider) {
  const configured = Boolean(process.env[provider === "gemini" ? "GEMINI_API_KEY" : "SAFE_BROWSING_API_KEY"]);
  const enabled = provider === "gemini" || process.env.SAFE_BROWSING_ENABLED === "true";
  const timestamp = verified.get(provider);
  const fresh = configured && enabled && timestamp !== undefined && Date.now() - timestamp < 5 * 60_000;
  return { configuration: configured ? "configured" : "unconfigured", enabled,
    connectivity: fresh ? "live_verified" : "not_verified", lastVerifiedAt: fresh ? new Date(timestamp).toISOString() : null,
    scope: "current_server_instance_last_5_minutes" };
}
