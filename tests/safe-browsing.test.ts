// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { canonicalizeForSafeBrowsing, safeBrowsingExpressions, urlHashes, isSensitiveDestination } from "../lib/server/safe-browsing-url";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";

describe("Safe Browsing byte canonicalization and hash expressions", () => {
  it.each([
    ["http://EXAMPLE.com", "http://example.com/"],
    ["http://..example..com../a//b/../c/./?a=//x#fragment", "http://example.com/a/c/?a=//x"],
    ["http://example.com/%25%32%35", "http://example.com/%25"],
    ["http://example.com/%252525", "http://example.com/%25"],
    ["http://example.com/a%23b", "http://example.com/a%23b"],
    ["http://example.com/%ff%00%20", "http://example.com/%FF%00%20"],
    ["http://example.com/é", "http://example.com/%C3%A9"],
    ["http://0xC0000201/", "http://192.0.2.1/"],
    ["http://0300.0.2.1/", "http://192.0.2.1/"],
    ["http://[2001:0db8:0000::1]/", "http://[2001:db8::1]/"],
    ["http://[::ffff:192.0.2.1]/", "http://192.0.2.1/"],
    ["http://[64:ff9b::c000:201]/", "http://192.0.2.1/"],
    ["http://example.com/\ta\r\nb", "http://example.com/ab"],
    ["http://例え.example/", "http://xn--r8jz45g.example/"],
  ])("canonicalizes %s", (input, expected) => expect(canonicalizeForSafeBrowsing(input)?.canonical).toBe(expected));
  it.each(["javascript:alert(1)", "https://", "http://[bad/", "x".repeat(2049)])("rejects invalid URL %s", raw => expect(canonicalizeForSafeBrowsing(raw)).toBeNull());
  it("generates exact path/query and bounded host/directory expressions with PSL boundaries", () => {
    const values = safeBrowsingExpressions("https://a.b.example.co.uk/1/2.html?param=1");
    expect(values).toContain("example.co.uk/1/2.html?param=1");
    expect(values).toContain("b.example.co.uk/1/");
    expect(values.some(s => s.startsWith("co.uk/"))).toBe(false);
    expect(safeBrowsingExpressions("https://a.b.c.d.e.example.com/1/2/3/4/5?x=y").length).toBeLessThanOrEqual(30);
    expect(safeBrowsingExpressions("http://192.0.2.1/1/")).toEqual(["192.0.2.1/1/", "192.0.2.1/"]);
  });
  it("uses exact 4-byte prefixes and 32-byte SHA256 hashes", () => {
    const hashes = urlHashes("https://example.com/");
    expect(Buffer.from(hashes[0]!.prefix, "base64")).toHaveLength(4);
    expect(Buffer.from(hashes[0]!.full, "base64")).toHaveLength(32);
  });
});

describe("Safe Browsing v5 adapter (mocked fixed-host fetch)", () => {
  const url = "https://example.com/";
  const fullHash = urlHashes(url)[0]!.full;
  const response = (values = {}) => new Response(JSON.stringify({ cacheDuration: "300s", fullHashes: [], ...values }), { headers: { "content-type": "application/json" } });
  const make = (fetcher: typeof fetch, options = {}) => createSafeBrowsingProvider({ apiKey: () => "synthetic-key", enabled: () => true, fetch: fetcher, ...options });
  it("only sends hash prefixes and places the API key in a header, never a URL", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response());
    const result = await make(fetcher).check([url, url]);
    expect(result.results).toHaveLength(1); expect(result.results[0]?.status).toBe("no_known_match");
    expect(fetcher).toHaveBeenCalledOnce();
    const [endpoint, init] = fetcher.mock.calls[0]!;
    expect(new URL(String(endpoint)).origin).toBe("https://safebrowsing.googleapis.com");
    expect(String(endpoint)).not.toContain("example.com"); expect(String(endpoint)).not.toContain("synthetic-key");
    expect(init?.headers).toEqual({ "x-goog-api-key": "synthetic-key" }); expect(init?.redirect).toBe("error");
    expect(result.check.detail).toContain("does not establish safety");
  });
  it("produces a threat match only for exact full-hash equality", async () => {
    const result = await make(async () => response({ fullHashes: [{ fullHash, fullHashDetails: [{ threatType: "SOCIAL_ENGINEERING" }] }] })).check([url]);
    expect(result.results[0]?.status).toBe("threat_match");
    expect(result.results[0]?.threatTypes).toEqual(["SOCIAL_ENGINEERING"]);
    expect(result.results[0]?.validUntil).toBeGreaterThan(Date.now());
  });
  it("does not turn a prefix collision into a threat", async () => {
    const collision = Buffer.from(fullHash, "base64"); collision[31] = collision[31]! ^ 1;
    const result = await make(async () => response({ fullHashes: [{ fullHash: collision.toString("base64"), fullHashDetails: [{ threatType: "MALWARE" }] }] })).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match");
  });
  it.each([
    { threatType: "FUTURE_THREAT" }, { threatType: "MALWARE", attributes: ["FUTURE_ATTRIBUTE"] },
    { threatType: "MALWARE", attributes: ["CANARY"] }, { threatType: "MALWARE", attributes: ["FRAME_ONLY"] },
  ])("ignores unsupported or non-enforceable detail %#", async detail => {
    const result = await make(async () => response({ fullHashes: [{ fullHash, fullHashDetails: [detail] }] })).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match");
  });
  it.each(["not-json", "{}", JSON.stringify({ cacheDuration: "-1s" }), JSON.stringify({ cacheDuration: "2s", fullHashes: [{ fullHash: "bad" }] })])("handles malformed provider responses %#", async body => {
    const result = await make(async () => new Response(body, { headers: { "content-type": "application/json" } })).check([url]);
    expect(result.check.status).toBe("provider_unavailable"); expect(result.results[0]?.status).toBe("provider_unavailable");
  });
  it("rejects full hashes from unrequested prefixes", async () => {
    const unexpected = Buffer.alloc(32, 1).toString("base64");
    const result = await make(async () => response({ fullHashes: [{ fullHash: unexpected, fullHashDetails: [] }] })).check([url]);
    expect(result.check.status).toBe("provider_unavailable");
  });
  it.each([false, true])("caches positive and negative results with service-specific expiration: threat=%s", async threat => {
    let time = 1_000;
    const fetcher = vi.fn<typeof fetch>(async () => response({ cacheDuration: "2.5s", fullHashes: threat ? [{ fullHash, fullHashDetails: [{ threatType: "MALWARE" }] }] : [] }));
    const p = make(fetcher, { now: () => time });
    await p.check([url]); time = 2_000; await p.check([url]); expect(fetcher).toHaveBeenCalledTimes(1);
    time = 3_501; await p.check([url]); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("never reuses a threat after 30 minutes even if the service TTL is longer", async () => {
    let time = 0;
    const fetcher = vi.fn<typeof fetch>(async () => response({ cacheDuration: "7200s", fullHashes: [{ fullHash, fullHashDetails: [{ threatType: "MALWARE" }] }] }));
    const p = make(fetcher, { now: () => time });
    const first = await p.check([url]); expect(first.results[0]?.validUntil).toBe(1_800_000);
    time = 1_800_001; await p.check([url]); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("does not cache failures, follows no redirects, and never retries automatically", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("upstream-secret", { status: 429 }));
    const p = make(fetcher); const result = await p.check([url]); await p.check([url]);
    expect(fetcher).toHaveBeenCalledTimes(2); expect(JSON.stringify(result)).not.toContain("upstream-secret");
  });
  it("enforces deadline and returns missing/disabled provider states", async () => {
    const result = await make(() => new Promise(() => undefined), { timeoutMs: 5 }).check([url]);
    expect(result.check.status).toBe("provider_unavailable");
    expect((await createSafeBrowsingProvider({ apiKey: () => undefined }).check([url])).check.status).toBe("not_assessed");
    expect((await createSafeBrowsingProvider({ apiKey: () => "synthetic", enabled: () => false }).check([url])).check.status).toBe("not_assessed");
  });
  it.each(["https://example.com/?token=secret", "https://user:pass@example.com/", "https://localhost/", "http://10.0.0.1/", "http://[::1]/"])('does not send sensitive/private destination %s', async sensitive => {
    const fetcher = vi.fn<typeof fetch>(async () => response());
    expect(isSensitiveDestination(sensitive)).toBe(true);
    expect((await make(fetcher).check([sensitive])).results[0]?.status).toBe("not_assessed");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("bounds URLs per scan and deduplicates hash-prefix requests", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response());
    const result = await make(fetcher).check(Array.from({ length: 8 }, (_, i) => `https://example.com/${i}`));
    expect(result.results).toHaveLength(5);
    const prefixes = new URL(String(fetcher.mock.calls[0]![0])).searchParams.getAll("hashPrefixes");
    expect(new Set(prefixes).size).toBe(prefixes.length); expect(prefixes.length).toBeLessThanOrEqual(150);
  });
});
