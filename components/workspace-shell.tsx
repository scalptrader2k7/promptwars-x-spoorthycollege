"use client";

import { useState } from "react";
import { AccessibleDialog } from "@/components/accessible-dialog";
import {
  analyzeRequestSchema,
  analyzeResponseSchema,
  type AnalyzeResponse,
} from "@/lib/analysis-schema";
import { isFirebaseClientConfigured } from "@/lib/firebase-client";

const DEMO_SAMPLE = {
  inputText:
    "Sample structured input for demo validation. Replace this placeholder domain prompt with the hackathon problem statement entities and workflow.",
  context: "Demo context: deterministic fallback works without external API keys.",
};

export function WorkspaceShell() {
  const [inputText, setInputText] = useState("");
  const [context, setContext] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [output, setOutput] = useState<AnalyzeResponse | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const firebaseReady = isFirebaseClientConfigured();

  function loadDemo() {
    setInputText(DEMO_SAMPLE.inputText);
    setContext(DEMO_SAMPLE.context);
    setFieldError("");
    setStatusMessage("Demo input loaded. Review or edit before submitting.");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedInput = analyzeRequestSchema.safeParse({
      inputText,
      context,
      mode: "standard",
    });

    if (!parsedInput.success) {
      setFieldError("Enter between 1 and 8,000 characters of input text.");
      setStatusMessage("Submission requires valid input text.");
      return;
    }

    setFieldError("");
    setIsPending(true);
    setStatusMessage("Running structured analysis.");

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsedInput.data),
      });

      const payload: unknown = await response.json();
      const validated = analyzeResponseSchema.safeParse(payload);
      if (!response.ok || !validated.success) {
        setStatusMessage("Analysis could not be completed. Check your input and try again.");
        return;
      }

      setOutput(validated.data);
      setStatusMessage("Structured output is ready for review.");
    } catch {
      setStatusMessage("Network error while contacting the analysis service.");
    } finally {
      setIsPending(false);
    }
  }

  function resetWorkspace() {
    setInputText("");
    setContext("");
    setFieldError("");
    setOutput(null);
    setStatusMessage("Workspace cleared.");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
            Hackathon Starter Template
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Structured AI &amp; Google Services Workspace
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-blue-900">
            Gemini API Ready
          </span>
          <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-slate-800">
            Firebase: {firebaseReady ? "Configured" : "Optional (Unconfigured)"}
          </span>
        </div>
      </header>

      <main id="main-content" className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <section aria-labelledby="input-heading" className="rounded-xl border border-slate-300 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="input-heading" className="text-lg font-bold text-slate-900">
                Primary Input
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Validated server-side with Zod before invoking Gemini or deterministic fallback.
              </p>
            </div>
            <button
              type="button"
              onClick={loadDemo}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Load Demo Input
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="inputText" className="block text-sm font-semibold text-slate-900">
                Input text
              </label>
              <textarea
                id="inputText"
                name="inputText"
                rows={6}
                value={inputText}
                onChange={(event) => {
                  setInputText(event.target.value);
                  if (fieldError) setFieldError("");
                }}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? "inputText-hint inputText-error" : "inputText-hint"}
                placeholder="Paste or type structured input to analyze..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900"
              />
              <p id="inputText-hint" className="mt-1 text-xs text-slate-600">
                Maximum 8,000 characters. Raw inputs are validated strictly before processing.
              </p>
              {fieldError && (
                <p id="inputText-error" role="alert" className="mt-1 text-sm font-medium text-red-800">
                  {fieldError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="context" className="block text-sm font-semibold text-slate-900">
                Optional context
              </label>
              <input
                id="context"
                name="context"
                type="text"
                value={context}
                onChange={(event) => setContext(event.target.value)}
                placeholder="Optional constraints, role, or metadata"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {isPending ? "Analyzing…" : "Run Structured Analysis"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                Clear Workspace
              </button>
            </div>

            <p className="sr-only" aria-live="polite">
              {statusMessage}
            </p>
            {statusMessage && (
              <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                {statusMessage}
              </p>
            )}
          </form>
        </section>

        <aside aria-labelledby="output-heading" className="rounded-xl border border-slate-300 bg-white p-6 shadow-xs">
          <h2 id="output-heading" className="text-lg font-bold text-slate-900">
            Structured Output
          </h2>

          {output ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-800">
                  Mode: {output.processing.mode === "gemini" ? "Gemini Live" : "Deterministic Fallback"}
                </span>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-900">
                  Confidence: {output.result.confidence}
                </span>
              </div>
              <p className="text-xs text-slate-600">{output.processing.notice}</p>
              <div>
                <h3 className="text-base font-bold text-slate-900">{output.result.title}</h3>
                <p className="mt-1 text-sm text-slate-700">{output.result.summary}</p>
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Key Points</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {output.result.keyPoints.map((point, index) => (
                    <li key={`${point}-${index}`}>{point}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Suggested Next Actions</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {output.result.actionItems.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </div>
              <p className="border-t border-slate-200 pt-3 text-xs text-slate-600">
                {output.result.disclaimer}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-600">
              Submit input or load the demo sample to inspect validated output, processing mode, and
              human-review disclaimers.
            </p>
          )}
        </aside>
      </main>

      <AccessibleDialog
        open={confirmResetOpen}
        title="Clear workspace?"
        description="This removes the current input and structured output from the active view."
        confirmLabel="Clear workspace"
        onConfirm={resetWorkspace}
        onClose={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
