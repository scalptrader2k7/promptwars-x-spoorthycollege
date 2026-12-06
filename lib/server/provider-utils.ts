import "server-only";
import type { ProviderCheck } from "../scam/contracts";

export const TIMEOUTS = { gemini: 12_000, safeBrowsing: 5_000 } as const;
export function providerCheck(provider: ProviderCheck["provider"], detail: string, configured = true, status: ProviderCheck["status"] = "provider_unavailable"): ProviderCheck {
  return { provider, availability: configured ? status === "provider_unavailable" ? "unavailable" : "available" : "not_configured", status, detail };
}

/** Deadline also bounds misbehaving injected providers; production calls receive cancellation. */
export async function withDeadline<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("provider_timeout")); }, timeoutMs);
  });
  try { return await Promise.race([operation(controller.signal), timeout]); }
  finally { clearTimeout(timer); }
}

export function safeProviderError(error: unknown): string {
  const name = typeof error === "object" && error !== null && "name" in error ? error.name : null;
  if ((error instanceof Error && error.message === "provider_timeout") || name === "AbortError" || name === "TimeoutError") return "Provider deadline exceeded.";
  const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : null;
  if (status === 429) return "Provider quota or rate limit reached.";
  if (status === 401) return "Provider credentials were rejected.";
  if (status === 403) return "Provider access denied; API enablement or key restrictions may prevent access.";
  if (status === 400 || status === 404) return "Provider model or request is unsupported.";
  if (status === 502) return "Provider gateway returned HTTP 502 (bad gateway).";
  if (status === 503) return "Provider returned HTTP 503 (service unavailable).";
  if (status === 504) return "Provider gateway returned HTTP 504 (gateway timeout).";
  if (name === "SyntaxError") return "Provider returned malformed JSON.";
  if (name === "ZodError") return "Provider structured output failed validation.";
  return "Provider request failed or returned invalid data.";
}
