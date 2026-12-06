import type { Evidence, NormalizedInput } from "./contracts";

export function safeParseUrl(raw: string): URL | null {
  if (!raw || raw.length > 2_048 || /[\s\\\u0000-\u001f\u007f]/u.test(raw)) return null;
  try {
    if (!/^https?:\/\//i.test(raw)) return null;
    const parsed = new URL(raw);
    return parsed.hostname && ["http:", "https:"].includes(parsed.protocol) ? parsed : null;
  } catch { return null; }
}

export function extractUrls(source: string, field: "content" | "sender" | "context" | "url" = "content"): NormalizedInput["urls"] {
  const found: NormalizedInput["urls"] = [];
  const seen = new Set<string>();
  const matches = field === "url" ? [{ 0: source, index: 0 }] : source.matchAll(/https?:\/\/[^\s<>"']+/gi);
  for (const match of matches) {
    let raw = match[0];
    if (field !== "url") {
      raw = raw.replace(/[.,;!?]+$/g, "");
      for (const [open, close] of [["(", ")"], ["[", "]"], ["{", "}"]]) {
        while (raw.endsWith(close!) && raw.split(close!).length > raw.split(open!).length) raw = raw.slice(0, -1);
      }
    }
    const parsed = safeParseUrl(raw);
    if (!parsed) continue;
    // Fragments do not affect the resource sent in an HTTP request. Preserve query and userinfo.
    parsed.hash = "";
    const normalized = parsed.href;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    found.push({ normalized, hostname: parsed.hostname, source: { field, start: match.index, end: match.index + raw.length, snippet: raw } });
    if (found.length === 50) break;
  }
  return found;
}

const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly"]);
const BRANDS = [{ name: "paypal", domains: ["paypal.com"] }, { name: "google", domains: ["google.com"] }, { name: "sbi", domains: ["sbi.co.in", "onlinesbi.sbi"] }];

export function analyzeUrls(urls: NormalizedInput["urls"]): Evidence[] {
  const evidence: Evidence[] = [];
  urls.forEach((item, index) => {
    const url = safeParseUrl(item.normalized);
    if (!url) return;
    const host = url.hostname.replace(/\.$/, "");
    function add(indicator: Evidence["indicator"], explanation: string) {
      evidence.push({ id: `url:${index}:${indicator}`, indicator, explanation, category: "phishing", provenance: "deterministic_rule", source: item.source, subject: item.normalized, manipulation: null });
    }
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[")) add("ip_host", "The host is an IP address; independently verify its owner.");
    if (url.username || url.password) add("userinfo", "Text before @ is userinfo, not the destination host.");
    if (host.split(".").some(label => label.startsWith("xn--"))) add("punycode", "Internationalized host encoding may disguise lookalike characters; it is not proof of fraud.");
    if (SHORTENERS.has(host)) add("shortener", "This known shortener conceals the final destination.");
    if (host.split(".").length >= 5 || /(?:login|secure|verify|kyc)[.-].*(?:login|secure|verify|kyc)/i.test(host)) add("subdomain_pattern", "The host has unusually layered or repeated security-related labels.");
    if (url.href.length > 300 || /%[0-9a-f]{2}/i.test(url.pathname) && /(?:login|verify|account)/i.test(url.pathname)) add("url_structure", "The URL has obfuscation or unusual length; inspect the destination carefully.");
    for (const brand of BRANDS) {
      if (host.includes(brand.name) && !brand.domains.some(d => host === d || host.endsWith(`.${d}`))) {
        add("brand_impersonation", `The host references ${brand.name} outside the curated official domains; possible impersonation.`);
        break;
      }
    }
  });
  return evidence;
}
