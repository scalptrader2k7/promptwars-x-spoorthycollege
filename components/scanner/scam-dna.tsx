import { scamDnaTaxonomy, type Assessment } from "@/lib/scam/contracts";
import { Icon } from "../ui/icon";
import { readable } from "./evidence";

export function ScamDna({ assessment }: { assessment: Assessment }) {
  const entries = assessment.scamDna ?? [];
  return <section className="scan-panel" aria-labelledby="scam-dna-heading">
    <div className="dna-heading"><Icon name="fingerprint" /><h2 id="scam-dna-heading">Scam DNA</h2></div>
    <p>Possible manipulation tactics and fraud mechanisms derived from supported evidence in this scan. Suspected patterns warrant independent verification and do not by themselves prove malicious intent.</p>
    {entries.length ? <>
      <div className="dna-profile">
        <svg className="dna-fingerprint" viewBox="0 0 116 140" role="img" aria-label={`${entries.length} detected tactics shown as categorical fingerprint bands; no intensity or confidence implied`}>
          {Array.from({ length: 12 }, (_, i) => {
            const x = 8 + i * 3.5, top = 8 + i * 4;
            return <path key={i} d={`M${x} 126 C${x + 3} 110 ${x} 90 ${x} 65 C${x} ${top} ${116 - x} ${top} ${116 - x} 65 C${116 - x} 90 ${110 - x} 113 ${104 - x} 130`} fill="none" stroke={i < entries.length ? (i % 2 ? "var(--magenta)" : "var(--violet-light)") : "var(--border-secondary)"} strokeWidth={i < entries.length ? 2 : 1} strokeLinecap="round" />;
          })}
        </svg>
        <div><p className="font-semibold">{entries.length} distinct {entries.length === 1 ? "tactic" : "tactics"} detected</p>
          <ul className="dna-tactic-list" aria-label="Detected Scam DNA tactic profile">{entries.map(entry => <li key={entry.tactic}>{scamDnaTaxonomy[entry.tactic].name} ({readable(scamDnaTaxonomy[entry.tactic].category)})</li>)}</ul>
        </div>
      </div>
      <ul className="dna-cards">{entries.map(entry => {
        const info = scamDnaTaxonomy[entry.tactic];
        const supporting = assessment.evidence.filter(e => entry.evidenceIds.includes(e.id));
        return <li key={entry.tactic}><h3>{info.name}</h3><p className="provenance">Category: {readable(info.category)} · Source: {entry.source === "mixed" ? "Mixed (Deterministic rules + AI inference)" : entry.source === "gemini" ? "AI inference" : "Deterministic rules"}</p>
          <p>{entry.contextualExplanation ?? info.definition}</p><p>Why it matters: {info.whyItMatters}</p><p>How to protect yourself: {entry.defensiveRecommendation ?? info.defensiveRecommendation}</p>
          <details><summary>Supporting evidence ({supporting.length})</summary><ul className="space-y-2">{supporting.map(item => <li key={item.id}>[{readable(item.provenance)}] {item.source?.snippet ? `“${item.source.snippet}” — ` : ""}{item.explanation}</li>)}</ul></details>
        </li>;
      })}</ul>
    </> : <p>{assessment.risk.status === "insufficient_evidence" ? "Insufficient evidence to profile manipulation tactics." : "No manipulation tactics were identified from the supported evidence. This does not guarantee safety."}</p>}
  </section>;
}
