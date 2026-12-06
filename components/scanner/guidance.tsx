import type { Category, ExposureStage } from "@/lib/scam/contracts";
import { getGuidance, getOfficialResource } from "@/lib/scam/guidance";

export const STAGES = [ ["received", "I only received the suspicious content"], ["clicked", "I clicked the suspicious link"], ["disclosed", "I shared sensitive information or credentials"], ["paid", "I transferred money"] ] as const;
export function ExposureSelector({ value, onChange }: { value: ExposureStage; onChange: (value: ExposureStage) => void }) {
  return <div><label htmlFor="exposure-stage">What happened so far?</label><select className="scan-field" id="exposure-stage" name="exposure" value={value} onChange={e => onChange(e.target.value as ExposureStage)}>{STAGES.map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}</select></div>;
}
export function Guidance({ stage, categories }: { stage: ExposureStage; categories: Category[] }) {
  return <section aria-labelledby="guidance-heading" className="scan-panel guidance-panel"><h2 id="guidance-heading">Prevention and recovery</h2><p>Guidance for: {STAGES.find(([value]) => value === stage)?.[1]}. Change the exposure stage above to update these steps without another scan.</p><ul className="list-disc space-y-3 pl-5">{getGuidance(stage, categories).map(item => <li key={item.id}>{item.text}{item.resource && <> <a href={getOfficialResource(item.resource).destination}>{getOfficialResource(item.resource).label}</a></>}</li>)}</ul><p>Keep sensitive details private. Reporting does not guarantee financial recovery.</p></section>;
}
