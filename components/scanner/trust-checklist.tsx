"use client";

import { useState } from "react";
import type { Evidence, TrustChecklistItem } from "@/lib/scam/contracts";

export function TrustChecklist({
  items,
  evidence,
}: {
  items: readonly TrustChecklistItem[];
  evidence: readonly Evidence[];
}) {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  function toggle(id: string) {
    setCheckedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  }

  const completedCount = items.filter(item => checkedIds.includes(item.id)).length;

  return (
    <section className="scan-panel" aria-labelledby="trust-checklist-heading">
      <h2 id="trust-checklist-heading">Trust verification checklist</h2>
      <p className="mt-1 text-sm text-muted">
        Completing these independent checks helps you verify safely; it does not reduce the risk score,
        authenticate the sender, or prove safety.
      </p>

      {items.length > 0 ? (
        <div className="mt-4 space-y-4">
          <div className="space-y-2">
            <p role="status" aria-live="polite" className="text-sm font-semibold text-primary">
              {completedCount} of {items.length} verification {items.length === 1 ? "check" : "checks"} completed
            </p>
            <progress
              value={completedCount}
              max={items.length}
              aria-label="Trust verification progress"
              className="h-2 w-full overflow-hidden rounded bg-interactive"
            />
          </div>

          <ul className="trust-list space-y-3">
            {items.map(item => {
              const isChecked = checkedIds.includes(item.id);
              const supporting = evidence.filter(e => item.evidenceIds.includes(e.id));
              return (
                <li key={item.id} className="">
                  <label className="flex items-start gap-2.5 font-semibold text-primary">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggle(item.id)}
                      className="mt-1 h-4 w-4 shrink-0"
                    />
                    <span>{item.instruction}</span>
                  </label>
                  <p className="mt-1.5 text-sm text-muted">Why it matters: {item.whyItMatters}</p>
                  {item.officialChannel && (
                    <p className="mt-1 text-xs font-semibold text-muted">
                      Recommended official channel: {item.officialChannel}
                    </p>
                  )}
                  {supporting.length > 0 && (
                    <ul className="mt-1.5 list-disc pl-5 text-xs text-muted">
                      {supporting.map(entry => (
                        <li key={entry.id}>
                          {entry.source?.snippet ? `“${entry.source.snippet}” — ` : ""}
                          {entry.explanation}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">
          No targeted verification checks were triggered because no scam indicators were found. Still verify
          unexpected requests through an official channel.
        </p>
      )}
    </section>
  );
}
