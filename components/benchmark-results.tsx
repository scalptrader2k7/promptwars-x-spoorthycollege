import { modes, type BenchmarkRun, type Mode } from "@/lib/benchmark/contracts";
import { calculateMetrics } from "@/lib/benchmark/metrics";

const names: Record<Mode, string> = { rules: "Rules only", gemini: "Gemini only", hybrid: "Hybrid (shared Gemini call)" };
const percent = (v: number | null) => v === null ? "Undefined" : `${(v * 100).toFixed(1)}%`;
const milliseconds = (v: number | null) => v === null ? "Unavailable" : `${v.toFixed(1)} ms`;

export function BenchmarkResults({ run }: { run: BenchmarkRun | null }) {
  if (!run || run.origin !== "measured") return <section className="scan-panel"><h2>Benchmark unavailable</h2><p>No validated measured results are available. A local CLI run is required; this page never invokes a provider.</p></section>;
  const complete = run.rows.filter(r => r.providerStatus === "completed").length;
  const errors = run.rows.filter(r => ["error", "interrupted"].includes(r.providerStatus)).length;
  const unexecuted = run.rows.filter(r => r.providerStatus === "not_requested").length;
  const requests = run.rows.reduce((n, r) => n + r.providerRequests, 0);
  const metrics = modes.map(mode => ({ mode, ...calculateMetrics(run.rows, mode) }));
  const paired = run.rows.filter(r => r.providerStatus === "completed");
  const comparison = modes.map(mode => ({ mode, ...calculateMetrics(paired, mode) }));
  return <div className="benchmark-content">
    <div className="benchmark-overview">
      <section className="scan-panel" aria-labelledby="benchmark-summary"><h2 id="benchmark-summary">Measured detection performance</h2>
        <p className="benchmark-status">{complete === run.rows.length ? "Complete evaluation" : "Incomplete evaluation"}: {complete} provider cases completed, {errors} failed, {unexecuted} unexecuted.</p>
        <p>{run.rows.length} project-authored synthetic cases: {run.rows.filter(r => r.expected === "scam").length} scam, {run.rows.filter(r => r.expected === "legitimate").length} legitimate, {run.rows.filter(r => r.expected === "ambiguous").length} ambiguous. Labels are not independently validated real-world ground truth.</p>
        <dl className="benchmark-facts"><div><dt>Rules evaluated</dt><dd>{run.rows.filter(r => r.rules.prediction !== "unexecuted").length}<small> / {run.rows.length}</small></dd></div><div><dt>Live AI completed</dt><dd>{complete}<small> / {run.rows.length}</small></dd></div><div><dt>Unique requests</dt><dd>{requests}</dd></div></dl>
      </section>
      <section className="scan-panel"><h2>Evaluation coverage</h2><p>Rules cover the complete dataset. Live AI evaluation is partial; missing cases are not negative classifications.</p>
        <div className="coverage-track" role="img" aria-label={`${complete} completed, ${errors} failed, ${unexecuted} unexecuted live AI cases`}><span className="completed" style={{width:`${complete / run.rows.length * 100}%`}} /><span className="failed" style={{width:`${errors / run.rows.length * 100}%`}} /><span className="remaining" style={{width:`${unexecuted / run.rows.length * 100}%`}} /></div>
        <div className="coverage-legend"><span><i aria-hidden="true" />{complete} completed</span><span><i aria-hidden="true" />{errors} failed</span><span><i aria-hidden="true" />{unexecuted} unexecuted</span></div>
        <p>{requests} unique Gemini requests serve both AI modes. Safe Browsing is disabled only in this experiment. No live execution is available from this page.</p>
      </section>
    </div>
    <section className="scan-panel" aria-labelledby="comparison-heading"><h2 id="comparison-heading">Mode comparison</h2>
      <p>Same cases, same threshold. This comparison uses only provider-completed cases across all three modes. Coverage includes every abstention in that subset. Undefined means a zero denominator. Full-dataset outcomes, including missing AI evaluations, remain in the matrices below.</p>
      <p id="comparison-scroll-hint" className="table-hint">Scroll sideways to see every mode. Focus the table and use the arrow keys, or swipe on touch screens.</p>
      <div className="table-scroll comparison-scroll" role="region" aria-label="Detection performance comparison" aria-describedby="comparison-scroll-hint" tabIndex={0}>
        <table className="benchmark-table min-w-[640px]"><caption className="py-2 text-left">Equivalent completed subset; ambiguous labels excluded; scroll horizontally on small screens</caption><thead><tr><th scope="col" className="p-2">Metric</th>{comparison.map(m => <th scope="col" className="p-2" key={m.mode}>{names[m.mode]}</th>)}</tr></thead>
          <tbody>{[
            ["Accuracy (paired definitive)", ...comparison.map(m => percent(m.accuracy))],
            ["Precision", ...comparison.map(m => percent(m.precision))],
            ["Recall (paired scam labels)", ...comparison.map(m => percent(m.recall))],
            ["F1 (end-to-end recall)", ...comparison.map(m => percent(m.f1))],
            ["False-positive rate", ...comparison.map(m => percent(m.falsePositiveRate))],
            ["False-negative rate (explicit negative predictions)", ...comparison.map(m => percent(m.falseNegativeRate))],
            ["Missed-positive rate (includes incomplete/abstained)", ...comparison.map(m => percent(m.missedPositiveRate))],
            ["Assessment coverage (binary decisions)", ...comparison.map(m => percent(m.coverage))],
            ["Abstention rate", ...comparison.map(m => percent(m.abstentionRate))],
            ["Provider/incomplete errors", ...comparison.map(m => String(m.errors))],
            ["Unexecuted definitive cases", ...comparison.map(m => String(m.unexecuted))],
            ["Conditional accuracy (classified only)", ...comparison.map(m => percent(m.conditionalAccuracy))],
            ["Median latency", ...comparison.map(m => milliseconds(m.latency.medianMs))],
            ["P95 latency", ...comparison.map(m => milliseconds(m.latency.p95Ms))],
          ].map(([label, ...cells]) => <tr key={label} className="border-t border-subtle"><th scope="row" className="p-2 font-medium">{label}</th>{cells.map((value, i) => <td className="p-2" key={i}>{value}</td>)}</tr>)}</tbody></table>
      </div>
      <p className="mt-3">Latencies include attempted cases with failures. Rules timing is local engine execution; Gemini timing is the shared provider call plus AI scoring. Hybrid timing sums that shared call and actual cached-result pipeline composition. Hybrid latency is not independently measured end-to-end latency. Normalization, process startup, queue spacing and HTTP transport are not compared.</p>
    </section>
    {complete > 0 && <section className="scan-panel"><h2>Comparison scope and full-set accounting</h2>
      <p>All modes below use the same {complete} provider-completed cases: {run.rows.filter(r => r.providerStatus === "completed" && r.expected === "scam").length} scam, {run.rows.filter(r => r.providerStatus === "completed" && r.expected === "legitimate").length} legitimate, {run.rows.filter(r => r.providerStatus === "completed" && r.expected === "ambiguous").length} ambiguous. Ambiguous cases remain outside binary metrics. This selected subset may be biased and does not replace the all-case metrics or account for missing AI evaluations.</p>
      <details><summary>Full-dataset operational metrics (includes incomplete evaluations)</summary><ul className="list-disc pl-5">{metrics.map(m => <li key={m.mode}>{names[m.mode]}: accuracy {percent(m.accuracy)}, precision {percent(m.precision)}, recall {percent(m.recall)}, F1 {percent(m.f1)}; coverage {percent(m.coverage)}. These totals use all definitive labels and must not be read as a completed head-to-head comparison.</li>)}</ul></details>
    </section>}
    <div className="matrix-grid">{metrics.map(m => <section className="scan-panel" key={m.mode} aria-labelledby={`matrix-${m.mode}`}><h2 id={`matrix-${m.mode}`}>{names[m.mode]} confusion matrix</h2>
      <div className="table-scroll" role="region" aria-label={`${names[m.mode]} matrix`} tabIndex={0}><table className="benchmark-table min-w-[440px]"><caption className="py-2 text-left">All-case outcomes, including missing evaluations; ambiguous labels excluded</caption><thead><tr><th scope="col" className="p-2">Actual</th>{["Scam", "Legitimate", "Abstain", "Error", "Unexecuted"].map(s => <th scope="col" className="p-2" key={s}>{s}</th>)}</tr></thead><tbody>{(["scam", "legitimate"] as const).map(label => <tr key={label} className="border-t border-subtle"><th scope="row" className="p-2">{label}</th>{Object.values(m.matrix[label]).map((n, i) => <td className="p-2" key={i} data-positive={n > 0}>{n}</td>)}</tr>)}</tbody></table></div>
      <p>TP {m.tp}, TN {m.tn}, FP {m.fp}, FN {m.fn}. Missed scam cases including abstentions/incomplete: {m.missedScamIds.length}.</p>
      <p>False-positive IDs: {m.falsePositiveIds.join(", ") || "None"}. Explicit false-negative IDs: {m.falseNegativeIds.join(", ") || "None"}.</p>
      <p>Ambiguous cases (separate): {Object.entries(m.ambiguous).map(([p, n]) => `${p}: ${n}`).join("; ")}.</p>
    </section>)}</div>
    <section className="scan-panel"><h2>Strengths, weaknesses and limits</h2>
      <p>All-case metrics are operational accounting, not a head-to-head comparison of different evaluated populations.</p>
      <details open><summary>Dataset and execution provenance</summary><p>Version: {run.datasetVersion}. Model: {run.model}. Alert threshold: {run.threshold} on the existing heuristic index. Last generated: {run.updatedAt}.</p><p className="break-all text-sm">Dataset SHA-256: {run.datasetSha256}</p></details>
      <ul className="list-disc space-y-2 pl-5">{metrics.map(m => <li key={m.mode}>{names[m.mode]} detected {m.tp} of {m.matrix.scam.scam + m.matrix.scam.legitimate + m.matrix.scam.abstain + m.matrix.scam.error + m.matrix.scam.unexecuted} labelled scam cases and generated {m.fp} false positives; {m.abstentions} definitive cases abstained. These are observations from this frozen synthetic set.</li>)}</ul>
      <p className="mt-3">AI-only scores are capped at 29 by the existing scorer. The benchmark threshold of 15 is an alert convention, not the app&apos;s moderate-risk cutoff of 30 or a probability of fraud. Rules-only empty evidence abstains; validated Gemini no-indicator reviews can classify negative. Provider failures leave AI/hybrid incomplete rather than being counted legitimate.</p>
      <p>Cases were project-authored, with small category/language samples and known heuristic overlap. This is not real-world accuracy, statistical significance or scientific validation. Gemini and hybrid share findings with deterministic URL hints excluded, so the comparison is controlled but does not measure independent calls or normal hint-assisted hybrid latency. Screenshot and reputation performance are outside this dataset.</p>
    </section>
  </div>;
}
