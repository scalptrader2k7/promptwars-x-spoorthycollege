import { Icon } from "../ui/icon";

export function AssessmentEmpty({ pending }: { pending: boolean }) {
  return <section className={`scan-panel assessment-empty${pending ? " is-pending" : ""}`} aria-labelledby="empty-heading">
    <div className="empty-art" aria-hidden="true"><div className="empty-orbit" /><div className="empty-orbit inner" /><span className="empty-shield"><Icon name="shield" /></span><span className="orbit-point one" /><span className="orbit-point two" /><span className="orbit-point three" /></div>
    <h2 id="empty-heading">{pending ? "Reviewing your content" : "Your assessment"}</h2>
    <p className="empty-intro">{pending ? "Analysis in progress. You can cancel the request." : "A clearer picture starts here. Paste a message, check a link, or upload a screenshot."}</p>
    <p>{pending ? "The result will distinguish supported evidence from missing or unavailable checks." : "Choose an input mode, add content and select Analyze. External checks are optional; local rules work without Google services."}</p>
    <ul className="empty-features"><li><Icon name="file" /><span>Understand the evidence<small>Source quotations, not guesswork.</small></span></li><li><Icon name="fingerprint" /><span>Recognize the tactics<small>Scam DNA and conversation checkpoints.</small></span></li><li><Icon name="shield" /><span>Know your next step<small>Independent verification and recovery guidance.</small></span></li></ul>
    <p className="empty-privacy"><Icon name="lock" />Submitted content and suspicious links are displayed as text. We never open submitted websites.</p>
  </section>;
}
