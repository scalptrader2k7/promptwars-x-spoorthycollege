import "server-only";

/** Same-length masks preserve original UTF-16 offsets. Heuristic, not a sensitive-data guarantee. */
export function redactText(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, s => "*".repeat(s.length))
    .replace(/\b\d(?:[\d -]{2,}\d)\b/g, s => "*".repeat(s.length))
    .replace(/\b(?:password|pin|otp|token|secret|api[_ -]?key)\s*[:=]\s*([^\s,;]+)/gi, (s: string, secret: string) => s.slice(0, s.length - secret.length) + "*".repeat(secret.length))
    .replace(/([?&](?:token|code|key|auth|session|password|email|otp)[^=&#]*=)([^&#\s]*)/gi, (_s, prefix: string, secret: string) => prefix + "*".repeat(secret.length));
}
