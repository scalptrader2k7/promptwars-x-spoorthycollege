import { useEffect, useState } from "react";
import type { ExposureStage } from "@/lib/scam/contracts";
import { getGuidance } from "@/lib/scam/guidance";
import { Icon } from "../ui/icon";
import { ScamDna } from "./scam-dna";
import { Guidance } from "./guidance";
import type { ScanResponse } from "@/lib/scam/scan-contracts";
import { ADVISORY_URL } from "./consent-controls";
import { EvidenceBreakdown, readable } from "./evidence";
import { TrustChecklist } from "./trust-checklist";
import { ProgressionTimeline } from "./progression-timeline";

const LEARN_MORE = new Set(["https://developers.google.com/safe-browsing/v4/usage-limits", "https://support.google.com/webmasters/answer/6350487", "https://www.google.com/about/unwanted-software-policy.html", "https://www.antiphishing.org/"]);
export function ScanResults({ result, exposure }: { result: ScanResponse; exposure?: ExposureStage }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const deadlines = result.reputation.flatMap(r => r.checkedAt !== null && r.validUntil !== null ? [Math.min(r.validUntil, r.checkedAt + 30 * 60_000)] : []);
    const deadline = Math.min(...deadlines);
    const timer = Number.isFinite(deadline) ? setTimeout(() => setNow(Date.now()), Math.max(0, deadline - Date.now())) : undefined;
    const refresh = () => setNow(Date.now());
    document.addEventListener("visibilitychange", refresh);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [result]);
  const expired = result.reputation.some(r => ["threat_match", "no_known_match"].includes(r.status) && (r.checkedAt === null || r.validUntil === null || r.checkedAt > now || r.validUntil <= now || r.validUntil - r.checkedAt > 30 * 60_000 || now - r.checkedAt >= 30 * 60_000));
  const { assessment } = result;
  const noIndicators = assessment.risk.status === "no_indicators";
  if (expired) return <section className="scan-panel" aria-labelledby="assessment-heading"><h2 id="assessment-heading" tabIndex={-1}>Assessment expired</h2><p role="status">Reputation information is no longer fresh. Analyze again to obtain a current assessment. Previous scores, provider findings and warnings are hidden.</p></section>;
  const categories = [...new Set(assessment.evidence.map(e => e.category))];
  return <div className="space-y-6">
    <section className="scan-panel risk-panel" data-severity={assessment.risk.severity} aria-labelledby="assessment-heading"><div className="risk-topline"><h2 id="assessment-heading" tabIndex={-1}>Risk assessment</h2><Icon name={assessment.risk.score === null ? "shield" : "alert"} /></div>
      <p className="risk-severity font-bold">{noIndicators ? "Low detected risk — no scam indicators found" : assessment.risk.severity === "insufficient_evidence" ? "Insufficient evidence" : `${readable(assessment.risk.severity)} risk`}</p>
      <p className="risk-index font-bold">{noIndicators ? "No numerical index assigned" : assessment.risk.score === null ? "No score available" : `${assessment.risk.score} / 100`}</p>
      <p className="risk-index-caption">Heuristic risk index</p>
      {assessment.risk.score !== null && <div className="risk-track" aria-hidden="true"><span style={{ width: `${assessment.risk.score}%` }} /></div>}
      <div className="immediate-action"><h3><Icon name="shield" />Immediate recommended action</h3><p>{getGuidance(exposure ?? assessment.input.exposure, categories)[0]?.text}</p></div>
      <p>This is a heuristic risk-indicator index, not a calibrated probability of fraud. Low risk and missing reputation matches do not guarantee safety.</p>
      <p>Scam categories: {categories.length ? categories.map(readable).join(", ") : "unknown"}.</p>
      <p>{noIndicators ? "Gemini found enough context to review this message, and the completed analysis found no supported scam indicators. This does not verify the sender, destination or safety of the content." : assessment.evidence.length ? `${assessment.evidence.length} supported indicators contributed to this assessment. Review their sources and explanations below.` : "There is not enough supported context or evidence to characterize the risk. A completed provider call alone does not establish that the content could be meaningfully assessed."}</p>
      {assessment.contextReview?.status === "assessable" && <p>Context review (AI inference, not independent verification): “{assessment.contextReview.source?.snippet}”</p>}
      <p>Analysis mode: {readable(assessment.processing.mode)}. Submitted as: {readable(assessment.input.mode)}.</p>
      <div className="result-meta"><span><Icon name="file" />{assessment.evidence.length} supported indicators</span>{assessment.providers.map(provider => <span key={provider.provider}>{provider.provider === "gemini" ? "Gemini" : "Safe Browsing"}: {readable(provider.status)}</span>)}</div>
    </section>
    <EvidenceBreakdown input={assessment.input} evidence={assessment.evidence} />
    <ScamDna assessment={assessment} />
    <ProgressionTimeline assessment={assessment} />
    <TrustChecklist
      key={JSON.stringify(assessment.trustChecklist ?? []) + assessment.input.content + assessment.input.url}
      items={assessment.trustChecklist ?? []}
      evidence={assessment.evidence}
    />
    <Guidance stage={exposure ?? assessment.input.exposure} categories={categories} />
    <section className="scan-panel" aria-labelledby="provider-heading"><h2 id="provider-heading">Checks and limitations</h2><ul className="space-y-3">{assessment.providers.map(provider => <li key={provider.provider}><h3>{provider.provider === "gemini" ? "Gemini" : "Google Safe Browsing"}: {readable(provider.status)}</h3><p>Availability: {readable(provider.availability)}. {provider.detail}</p></li>)}</ul>
      {assessment.input.mode === "screenshot" && <div><h3>Screenshot interpretation: {readable(result.imageAnalysis.status)}</h3><p>{result.imageAnalysis.limitation}</p>{result.imageAnalysis.transcription && <><p>Model-transcribed screenshot text — unverified AI inference:</p><pre className="whitespace-pre-wrap break-words font-sans">{result.imageAnalysis.transcription}</pre></>}</div>}
      <details open><summary>Analysis limitations ({assessment.limitations.length})</summary><ul className="list-disc space-y-1 pl-5">{assessment.limitations.map((text, i) => <li key={i}>{text}</li>)}</ul></details>
      {result.notices.filter(n => n.kind !== "google_threat_warning").map((notice, i) => <p key={i}>{notice.kind === "privacy" ? "Submitted content is displayed as text. Only curated official resources and provider information pages are linked." : notice.text}</p>)}
    </section>
    <section className="scan-panel" aria-labelledby="reputation-heading"><h2 id="reputation-heading">Independent URL reputation</h2>
      {!result.reputation.length && <p>No URL reputation findings. Check the provider status above.</p>}
      {result.reputation.map((rep, i) => <div key={i} className="space-y-2 border-b border-subtle py-3"><p className="break-words">{rep.url}</p><p>Origin: {readable(rep.origin)}.</p><p>{rep.status === "no_known_match" ? "Completed: no known threat match. This does not establish safety." : rep.status === "threat_match" ? `Potential threat match: ${rep.threatTypes.map(readable).join(", ")}` : readable(rep.status)}</p>{rep.origin === "unverified_image_transcription" && <p>The URL was transcribed by Gemini and may be wrong. A reputation match does not verify screenshot transcription.</p>}{rep.checkedAt !== null && <p>Checked: {new Date(rep.checkedAt).toISOString()}. Valid until: {rep.validUntil === null ? "unknown" : new Date(rep.validUntil).toISOString()}.</p>}
        {rep.status === "threat_match" && result.notices.filter(n => n.kind === "google_threat_warning" && n.subject === rep.url).map((notice, index) => <div key={index} className="threat-warning"><h3>Warning: this destination may be risky</h3><p>{notice.text}</p><p><a href={ADVISORY_URL} target="_blank" rel="noreferrer">{notice.attribution ?? "Advisory provided by Google"}</a></p><ul>{notice.learnMore.map(url => <li key={url}>{LEARN_MORE.has(url) ? <a href={url} target="_blank" rel="noreferrer">Learn more: {new URL(url).hostname}</a> : <span>{url}</span>}</li>)}</ul></div>)}
      </div>)}
    </section>
  </div>;
}
