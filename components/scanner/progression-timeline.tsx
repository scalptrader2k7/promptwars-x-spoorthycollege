import { scamDnaTaxonomy, type Assessment } from "@/lib/scam/contracts";
import { readable } from "./evidence";

export function ProgressionTimeline({ assessment }: { assessment: Assessment }) {
  const timeline = assessment.progressionTimeline;
  if (!timeline || timeline.status === "not_applicable") return null;
  if (timeline.status !== "available") return <section className="scan-panel" aria-labelledby="progression-heading">
    <h2 id="progression-heading">Conversation progression</h2>
    <p>{timeline.status === "insufficient_structure" ? "Timeline unavailable: conversation boundaries could not be reliably established. Use a speaker label for each message." : "Insufficient evidence to identify suspicious progression in this conversation. This does not establish safety."}</p>
  </section>;
  const earliest = timeline.checkpoints.find(c => c.id === timeline.earliestDangerCheckpointId);
  return <section className="scan-panel" aria-labelledby="progression-heading">
    <h2 id="progression-heading">Conversation progression</h2>
    <p>Observed signals in original message order. Earlier context is not classified as fraudulent because of later messages. Speaker labels and timestamps are unverified.</p>
    {earliest ? <p className="timeline-intervention font-semibold">Earliest recommended intervention: Turn {timeline.turns.find(t => t.id === earliest.turnId)?.order}. {earliest.recommendation}</p> : <p>No strong danger checkpoint was supported. Review the pause and verify advice below.</p>}
    <ol className="timeline-turns space-y-4" aria-label="Conversation turns">
      {timeline.turns.map(turn => <li key={turn.id} className="min-w-0 break-words">
        <h3>Turn {turn.order}: {turn.speaker}{turn.timestamp ? ` (${turn.timestamp})` : ""}</h3>
        {turn.observations.length === 0 ? <p>Conversation context: no supported suspicious stage identified in this turn.</p> : <>
          <p>Tactics: {turn.tactics.length ? turn.tactics.map(t => scamDnaTaxonomy[t].name).join(", ") : "No mapped tactic"}.</p>
          {timeline.checkpoints.filter(c => c.turnId === turn.id).map(checkpoint => <div key={checkpoint.id} className={checkpoint.strength === "strong" ? "danger-checkpoint" : "pause-checkpoint"}>
            <p className="font-semibold">{checkpoint.id === earliest?.id ? "Earliest strong danger checkpoint" : checkpoint.strength === "strong" ? "Danger checkpoint" : "Pause and verify"}</p>
            <p>{turn.observations.find(o => o.evidenceIds.some(id => checkpoint.evidenceIds.includes(id)))?.stage}</p>
            <blockquote className="my-2 whitespace-pre-wrap">“{checkpoint.quotation}”</blockquote>
            <p>{checkpoint.explanation}</p>
            <p>Recommended action: {checkpoint.recommendation}</p>
            <p className="text-sm">Evidence: {checkpoint.evidenceIds.map(id => `${id} (${readable(assessment.evidence.find(e => e.id === id)!.provenance)})`).join(", ")}</p>
          </div>)}
        </>}
      </li>)}
    </ol>
  </section>;
}
