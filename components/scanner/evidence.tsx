import type { Evidence, NormalizedInput } from "@/lib/scam/contracts";

export const readable = (value: string) => value.replaceAll("_", " ");
export function HighlightedSource({ text, evidence, field }: { text: string; evidence: Evidence[]; field: "content" | "url" | "sender" | "context" }) {
  const ranges = evidence.flatMap(item => item.source?.field === field && text.slice(item.source.start, item.source.end) === item.source.snippet ? [item.source] : []).sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ start: range.start, end: range.end });
  }
  let cursor = 0;
  const parts = merged.map(range => {
    const before = text.slice(cursor, range.start);
    cursor = range.end;
    return <span key={range.start}>{before}<mark>{text.slice(range.start, range.end)}</mark></span>;
  });
  return <pre className="whitespace-pre-wrap break-words font-sans">{parts}{text.slice(cursor)}</pre>;
}
export function EvidenceBreakdown({ input, evidence }: { input: NormalizedInput; evidence: Evidence[] }) {
  return <section aria-labelledby="evidence-heading" className="scan-panel"><h2 id="evidence-heading">Why this assessment?</h2>
    {!evidence.length && <p>No supported indicators were found. This does not establish safety.</p>}
    <ul className="evidence-list space-y-4">{evidence.map(item => <li key={item.id} className=""><h3>{readable(item.indicator)} — {readable(item.provenance)}</h3><p>{item.explanation}</p><p>Category: {readable(item.category)}{item.manipulation ? ` · Manipulation: ${readable(item.manipulation)}` : ""}</p>{item.source && <blockquote className="my-2"><p>“{item.source.snippet}”</p><p className="text-xs">Source: {item.source.field}, characters {item.source.start}–{item.source.end}</p></blockquote>}{item.subject && <p className="break-words">Subject: {item.subject}</p>}{item.provenance === "ai_inference" && <p>AI inference; not independently verified.{!item.source && " Based on screenshot interpretation; no verified text quotation or source offsets."}</p>}</li>)}</ul>
    <details><summary className="cursor-pointer font-semibold">Submitted content with supported phrases highlighted</summary><p>Highlights use validated source positions. All content below is inert text.</p>{(["content", "url", "sender", "context"] as const).map(field => input[field] && <div key={field} className="my-3"><h3>{readable(field)}</h3><HighlightedSource text={input[field]} evidence={evidence} field={field} /></div>)}</details>
  </section>;
}
