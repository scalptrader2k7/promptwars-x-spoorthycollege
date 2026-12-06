import { type Category, type ExposureStage, type Recommendation, resourceIdSchema } from "./contracts";

/** Only these curated destinations can become reporting links. Never accept provider URLs. */
export const OFFICIAL_RESOURCES = {
  cybercrime: { label: "National Cyber Crime Reporting Portal", destination: "https://cybercrime.gov.in/", purpose: "Report actual cybercrime" },
  financial_1930: { label: "Financial cybercrime helpline 1930", destination: "tel:1930", purpose: "Urgent financial fraud reporting" },
  chakshu: { label: "Sanchar Saathi Chakshu", destination: "https://www.sancharsaathi.gov.in/", purpose: "Report suspected fraudulent calls, SMS or WhatsApp communications; not financial-loss complaints" },
  i4c_suspect: { label: "I4C Report Suspect", destination: "https://cybercrime.gov.in/Webform/cyber_suspect.aspx", purpose: "Report suspect identifiers; not a substitute for a crime complaint" },
} as const;

export function getOfficialResource(id: unknown) { return OFFICIAL_RESOURCES[resourceIdSchema.parse(id)]; }

export function getGuidance(stage: ExposureStage, categories: readonly Category[]): Recommendation[] {
  const result: Recommendation[] = [];
  const add = (id: string, text: string, resource: Recommendation["resource"] = null) => result.push({ id, text, resource });
  add("verify", "Pause contact. Verify through a known official app or independently obtained phone number. Do not use contact details supplied in the suspicious message.");
  if (stage === "received") {
    add("received:avoid", "Do not open links, send money, install software or disclose OTPs, passwords or PINs.");
    add("report:communication", "For suspicious calls, SMS or WhatsApp communications in India, use Chakshu on Sanchar Saathi.", "chakshu");
    add("report:suspect", "Suspect URLs, phone numbers and other identifiers can be reported through I4C Report Suspect. Supply only necessary information.", "i4c_suspect");
  }
  if (stage !== "received") add("clicked:contain", "Close the page. Do not enter information or approve prompts. Check downloads, browser permissions and installed apps; use trusted device security tools.");
  if (stage === "disclosed" || stage === "paid") {
    add("disclosed:secure", "From a trusted device, change exposed and reused passwords, revoke active sessions, and enable multi-factor authentication. Contact the institution through a known official channel if financial details were exposed.");
    add("report:crime", "Report actual cybercrime through the National Cyber Crime Reporting Portal. Keep necessary transaction references and messages privately; do not share passwords or OTPs.", "cybercrime");
  }
  if (stage === "paid") {
    add("paid:bank", "Contact your bank or payment provider immediately to report fraud and ask about blocking further transfers or available dispute options.");
    add("paid:1930", "In India, promptly call 1930 for financial cybercrime and follow the official complaint process. Reporting does not guarantee recovery.", "financial_1930");
    add("paid:recovery", "Do not pay anyone promising guaranteed recovery or release of funds.");
  }
  if (categories.includes("remote_access")) add("category:remote", "If remote control was enabled, disconnect the device from the network, end access and seek trusted technical support. Secure accounts from another trusted device.");
  if (categories.includes("advance_fee")) add("category:fee", "Verify the employer or offer independently before paying any recruitment or release fee.");
  if (categories.includes("impersonation")) add("category:authority", "Independently contact the claimed institution. A claimed official identity does not authenticate the sender.");
  return result;
}
