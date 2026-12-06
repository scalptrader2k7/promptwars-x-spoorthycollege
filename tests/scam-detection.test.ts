import { describe, expect, it, vi } from "vitest";
import { assessDeterministically } from "../lib/scam/engine";
import { isGrounded } from "../lib/scam/evidence";
import { extractUrls, safeParseUrl } from "../lib/scam/urls";

describe("grounded scam rules", () => {
  it.each([
    "Your bank will never ask you to share your OTP or password. Use our official app.",
    "Never share your OTP with anyone. Do not send your PIN.",
    "We offer you a software engineering job. Please review the contract and contact our recruitment team.",
    "Your monthly bank statement is available in the official app.",
    "We do not ask for your password. Never install remote access software.",
  ])("avoids an obvious false positive: %s", content => {
    const result = assessDeterministically({ mode: "text", content });
    expect(result.evidence).toEqual([]); expect(result.risk.score).toBeNull();
  });
  it.each([
    ["Urgent: update KYC immediately or your account will be suspended. Send your OTP to verify.", "credential_request"],
    ["You are hired for this job; pay a registration fee first.", "advance_fee"],
    ["You won a lottery prize of one million!", "unrealistic_reward"],
    ["I am a police officer; transfer money now or face arrest.", "authority_claim"],
    ["Please enter your password to verify access.", "credential_request"],
    ["Install AnyDesk so we can resolve your issue.", "remote_access"],
    ["Do not contact your bank or tell your family.", "avoid_verification"],
    ["Transfer the processing fee to our personal account.", "payment_request"],
  ])("detects contextual indicator in %s", (content, indicator) => {
    const result = assessDeterministically({ mode: "text", content });
    expect(result.evidence.map(e => e.indicator)).toContain(indicator);
    for (const item of result.evidence) expect(isGrounded(item.source!, result.input)).toBe(true);
  });
  it("handles a conversation and does not let an earlier warning hide a later demand", () => {
    const result = assessDeterministically({ mode: "text", content: "User: Never share an OTP.\nCaller: Send your OTP immediately to verify." });
    const e = result.evidence.find(e => e.indicator === "credential_request")!;
    expect(e.source!.snippet).toContain("Caller");
    expect(isGrounded({ ...e.source!, snippet: "invented quote" }, result.input)).toBe(false);
  });
  it("does not classify isolated keywords", () => {
    expect(assessDeterministically({ mode: "text", content: "OTP bank lottery urgent police" }).evidence).toEqual([]);
  });
  it("assesses screenshot context only with explicit image limitation", () => {
    const result = assessDeterministically({ mode: "screenshot", context: "Send your OTP.", image: { mimeType: "image/jpeg", bytes: new Uint8Array([255, 216, 255, 0]) } });
    expect(result.evidence[0]?.source?.field).toBe("context");
  });
});

describe("URL analysis without network activity", () => {
  it.each(["javascript:alert(1)", "file:///etc/passwd", "https://", "https://[bad", "https://example.com\\@other.example", "https://exa mple.com", "example.com", "https://example.com\n"])('rejects malformed or unsupported URL %s', raw => expect(safeParseUrl(raw)).toBeNull());
  it.each(["https://example.com/", "http://example.org/path", "https://new.example/unfamiliar", "https://sbi.co.in/", "https://accounts.google.com/"])("does not flag benign URL %s", url => {
    expect(assessDeterministically({ mode: "url", url }).evidence).toEqual([]);
  });
  it.each([
    ["https://paypal.com@review.example/", "userinfo"], ["https://192.0.2.1/", "ip_host"],
    ["https://[2001:db8::1]/", "ip_host"], ["https://xn--pple-43d.example/", "punycode"],
    ["https://login.secure.verify.accounts.example.com/", "subdomain_pattern"],
    ["https://paypal.com.review.example/", "brand_impersonation"],
    ["https://bit.ly/reserved-test-only", "shortener"],
  ])("flags structure without claiming verified fraud: %s", (url, indicator) => {
    const result = assessDeterministically({ mode: "url", url });
    expect(result.evidence.map(e => e.indicator)).toContain(indicator);
    expect(result.risk.score).toBeLessThan(60);
    expect(result.evidence.every(e => isGrounded(e.source!, result.input))).toBe(true);
  });
  it("normalizes host, port, fragment and deduplicates while retaining source offsets", () => {
    const content = "Visit https://EXAMPLE.com:443/a#one and https://example.com/a#two.";
    const urls = extractUrls(content);
    expect(urls).toHaveLength(1); expect(urls[0]!.normalized).toBe("https://example.com/a");
    expect(content.slice(urls[0]!.source.start, urls[0]!.source.end)).toBe(urls[0]!.source.snippet);
    expect(extractUrls("https://example.com/?a=1 https://example.com/?a=2")).toHaveLength(2);
  });
  it("caps extraction at 50 destinations", () => expect(extractUrls(Array.from({ length: 60 }, (_, i) => `https://example.com/${i}`).join(" "))).toHaveLength(50));
  it("preserves IPv6 brackets, meaningful URL punctuation and balanced paths", () => {
    expect(extractUrls("https://[2001:db8::1]", "url")[0]?.hostname).toBe("[2001:db8::1]");
    expect(extractUrls("https://example.com/path!", "url")[0]?.normalized).toBe("https://example.com/path!");
    expect(extractUrls("(https://example.com/path)")[0]?.normalized).toBe("https://example.com/path");
    expect(extractUrls("https://example.com/a(b)")[0]?.normalized).toBe("https://example.com/a(b)");
  });
  it("makes no network calls and discloses malformed URL limitations", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      expect(assessDeterministically({ mode: "url", url: "not a url" }).limitations.join(" ")).toContain("not parseable");
      assessDeterministically({ mode: "url", url: "https://192.0.2.1/" });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally { fetchSpy.mockRestore(); }
  });
});
