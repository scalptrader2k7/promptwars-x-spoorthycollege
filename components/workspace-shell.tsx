"use client";

import { useEffect, useRef, useState } from "react";
import { AppShell } from "./app-shell";
import { Icon } from "./ui/icon";
import { AssessmentEmpty } from "./scanner/assessment-empty";
import { ScannerInput } from "./scanner/scanner-input";
import { ConsentControls } from "./scanner/consent-controls";
import { Examples } from "./scanner/examples";
import { ExposureSelector, Guidance } from "./scanner/guidance";
import { ScanResults } from "./scanner/scan-results";
import { buildScanRequest, EMPTY_DRAFT, fileError, NO_CONSENT, requestScan, REQUEST_TIMEOUT_MS, type ProviderConsent, type ScannerDraft } from "@/lib/scanner-client";
import type { ScanResponse } from "@/lib/scam/scan-contracts";

export function WorkspaceShell() {
  const [draft, setDraft] = useState<ScannerDraft>(EMPTY_DRAFT);
  const [consent, setConsent] = useState<ProviderConsent>(NO_CONSENT);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ target: string } | null>(null);
  const active = useRef<{ id: number; controller: AbortController } | null>(null);
  const sequence = useRef(0);
  useEffect(() => () => { active.current?.controller.abort(); active.current = null; }, []);
  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.target)?.focus();
  }, [focusRequest]);

  function cancel(message = "Analysis cancelled. You can edit the input and try again.") {
    active.current?.controller.abort();
    active.current = null;
    setPending(false);
    setStatus(message);
  }
  function edit(next: ScannerDraft) {
    cancel("");
    setDraft(next);
    setConsent(previous => ({ ...previous, reviewedNonSensitive: false }));
    setResult(null);
    setError("");
  }
  function selectFile(file: File | null) {
    edit({ ...draft, file: file && !fileError(file) ? file : null });
    if (!file) setError("Choose one screenshot file.");
    else if (fileError(file)) setError(fileError(file)!);
  }
  async function analyze(event: React.FormEvent) {
    event.preventDefault();
    if (active.current) return;
    let init: RequestInit;
    try { init = buildScanRequest(draft, consent); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Check your input."); setFocusRequest({ target: "input-error" }); return; }
    const controller = new AbortController();
    const id = ++sequence.current;
    active.current = { id, controller };
    setPending(true); setError(""); setResult(null); setStatus("Analyzing submitted content. External checks run only with your consent.");
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, REQUEST_TIMEOUT_MS);
    try {
      const response = await requestScan(init, controller.signal);
      if (active.current?.id !== id) return;
      setResult(response); setStatus("Analysis complete. Review the risk assessment, evidence and limitations.");
      setFocusRequest({ target: "assessment-heading" });
    } catch (cause) {
      if (active.current?.id !== id) return;
      setError(timedOut ? "Analysis timed out. Try again or use local-only analysis." : controller.signal.aborted ? "Analysis cancelled." : cause instanceof TypeError ? "Network connection failed. Check your connection and try again." : cause instanceof Error ? cause.message : "Analysis failed. Try again.");
      setStatus("");
      setFocusRequest({ target: "input-error" });
    } finally {
      clearTimeout(timer);
      if (active.current?.id === id) { active.current = null; setPending(false); }
    }
  }
  return <AppShell active="scanner">
    <header className="workspace-header"><div><h1>AI Scam Shield</h1><p>Detect, explain and prevent digital scams.</p></div><span className="workspace-note"><Icon name="lock" />Your content. Your consent.</span></header>
    <main id="main-content" className="scanner-workspace">
      <div className="scanner-column"><section aria-labelledby="scanner-heading" className="scan-panel scanner-editor"><div className="panel-title scanner-toolbar"><div className="panel-title"><Icon name="scan" /><h2 id="scanner-heading">Unified scam scanner</h2></div><button className="primary-button" type="submit" form="scanner-form" disabled={pending}><Icon name={pending ? "layers" : "scan"} />{pending ? "Analyzing…" : "Analyze"}{!pending && <Icon name="arrow" />}</button></div><p>Check suspicious content before acting. Remove personal information, passwords and account details.</p>
        <form id="scanner-form" noValidate onSubmit={analyze} className="space-y-5">
          <ScannerInput draft={draft} error={error} onChange={edit} onFile={selectFile} />
          <ExposureSelector value={draft.exposure} onChange={exposure => { if (active.current) cancel(); setDraft(previous => ({ ...previous, exposure })); }} />
          <ConsentControls value={consent} onChange={next => { cancel(""); setConsent(next); setResult(null); setError(""); }} />
          <div className="scan-actions">{pending && <button className="secondary-button" type="button" onClick={() => cancel()}>Cancel analysis</button>}<button className="secondary-button" type="button" onClick={() => { cancel("Scanner cleared."); setDraft(EMPTY_DRAFT); setConsent(NO_CONSENT); setResult(null); setError(""); }}>Clear / new scan</button></div>
          <p role="status" aria-live="polite" aria-atomic="true">{status}</p>
          {result && <a href="#assessment-heading">Go to assessment</a>}
          <p className="text-xs text-slate-600">Cancelling stops this browser’s request. Server/provider work already started may still finish. Nothing is saved to browser storage.</p>
          <Examples onSelect={example => { edit({ ...EMPTY_DRAFT, mode: example.mode, content: example.mode === "text" ? example.content : "", url: example.mode === "url" ? example.content : "" }); setStatus("Synthetic example loaded. Review it and select Analyze."); setFocusRequest({ target: example.mode === "url" ? "scan-url" : "scan-content" }); }} />
        </form>
      </section></div>
      <div className="results-column" aria-label="Analysis results" aria-busy={pending}>{result ? <ScanResults result={result} exposure={draft.exposure} /> : <><AssessmentEmpty pending={pending} /><Guidance stage={draft.exposure} categories={[]} /></>}</div>
    </main>
  </AppShell>;
}
