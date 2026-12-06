import { evidenceSchema, type Evidence, type NormalizedInput } from "./contracts";

export function isGrounded(source: NonNullable<Evidence["source"]>, input: Pick<NormalizedInput, "content" | "sender" | "context" | "url">): boolean {
  return source.start >= 0 && source.end <= input[source.field].length &&
    source.end > source.start && input[source.field].slice(source.start, source.end) === source.snippet;
}

/** Recover model counting mistakes only when the exact quote has one unambiguous source location. */
export function groundSourceSpan(source: NonNullable<Evidence["source"]>, input: Pick<NormalizedInput, "content" | "sender" | "context" | "url">): NonNullable<Evidence["source"]> | null {
  if (isGrounded(source, input)) return source;
  const value = input[source.field];
  const start = value.indexOf(source.snippet);
  if (!source.snippet || start < 0 || value.indexOf(source.snippet, start + 1) !== -1) return null;
  const grounded = { ...source, start, end: start + source.snippet.length };
  return isGrounded(grounded, input) ? grounded : null;
}

/** Keep one semantic signal per subject; stable ordering makes provider order irrelevant. */
export function deduplicateEvidence(items: readonly Evidence[]): Evidence[] {
  const sorted = items.map(e => evidenceSchema.parse(e)).sort((a, b) =>
    a.id.localeCompare(b.id, "en") || JSON.stringify(a).localeCompare(JSON.stringify(b), "en"));
  const seen = new Set<string>();
  const ids = new Set<string>();
  return sorted.filter(e => {
    const key = `${e.provenance}:${e.indicator}:${e.subject ?? "text"}`;
    if (seen.has(key) || ids.has(e.id)) return false;
    seen.add(key); ids.add(e.id); return true;
  });
}
