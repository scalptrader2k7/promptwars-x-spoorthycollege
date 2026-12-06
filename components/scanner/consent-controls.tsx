import { PRIVACY_DISCLOSURE } from "@/lib/scam/scan-contracts";
import type { ProviderConsent } from "@/lib/scanner-client";

export const ADVISORY_URL = "https://developers.google.com/safe-browsing/v4/support";
export function ConsentControls({ value, onChange }: { value: ProviderConsent; onChange: (value: ProviderConsent) => void }) {
  return <fieldset className="privacy-controls space-y-3">
    <legend className="px-1 font-semibold">Privacy and optional Google checks</legend>
    <p>By default, rules run on this app’s server. Content is sent to this app, with no external provider calls. We do not save scan history.</p>
    <p id="gemini-disclosure">{PRIVACY_DISCLOSURE.gemini}</p>
    <label className="check-label"><input type="checkbox" checked={value.gemini} aria-describedby="gemini-disclosure" onChange={e => onChange({ ...value, gemini: e.target.checked })} /> Use Gemini for context and screenshot interpretation</label>
    <label className="check-label"><input type="checkbox" checked={value.reviewedNonSensitive} onChange={e => onChange({ ...value, reviewedNonSensitive: e.target.checked })} /> I reviewed the content and removed sensitive or personal information</label>
    <p id="reputation-disclosure">{PRIVACY_DISCLOSURE.safeBrowsing}</p>
    <p>Google’s information may be incomplete or incorrect: risky sites may be missed and benign sites may be flagged. This non-commercial college MVP is not endorsed by Google.</p>
    <a href={ADVISORY_URL} target="_blank" rel="noreferrer">Safe Browsing Advisory</a>
    <label className="check-label"><input type="checkbox" checked={value.safeBrowsing} aria-describedby="reputation-disclosure" onChange={e => onChange({ ...value, safeBrowsing: e.target.checked })} /> Check URL reputation with Google Safe Browsing</label>
    <p className="text-xs text-muted">Provider consent applies to this scan form. Content edits clear the sensitive-information review. Clear resets all consent. A provider may be disabled or unavailable even when selected.</p>
  </fieldset>;
}
