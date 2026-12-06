export const EXAMPLES = [
  { label: "Banking / KYC phishing", mode: "text", content: "Urgent: Your bank account will be blocked. Send your OTP immediately to complete KYC at https://bank-verify.example.com/." },
  { label: "Employment advance fee", mode: "text", content: "Congratulations! You are selected for a guaranteed job. Pay a registration fee before the interview. Offer details: https://jobs.example.org/." },
  { label: "Digital arrest impersonation", mode: "text", content: "This is the police. You are under digital arrest. Transfer money immediately and do not tell anyone. Do not contact your bank." },
  { label: "Suspicious website", mode: "url", content: "https://sbi.login.secure.verify.example.com/kyc" },
  { label: "Legitimate communication", mode: "text", content: "The college library will close at 5 pm on Friday. Please return borrowed books at the desk. No payment or account details are required." },
] as const;

export function Examples({ onSelect }: { onSelect: (example: typeof EXAMPLES[number]) => void }) {
  return <details><summary className="cursor-pointer font-semibold">Try a synthetic example</summary><p className="my-2">Made-up scenarios using reserved example domains. Selecting one fills the form; Analyze runs the real scanner.</p><div className="flex flex-wrap gap-2">{EXAMPLES.map(example => <button className="secondary-button" type="button" key={example.label} onClick={() => onSelect(example)}>{example.label}</button>)}</div></details>;
}
