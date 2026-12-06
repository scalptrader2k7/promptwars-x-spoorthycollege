// @vitest-environment node
import sharp from "sharp";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { handleScanRequest, GET } from "../app/api/scan/route";
import { scanRequestSchema, scanResponseSchema, DISCLOSURE_VERSION } from "../lib/scam/scan-contracts";
import { MAX_SCREENSHOT_BYTES } from "../lib/scam/contracts";
import { normalizeInput } from "../lib/scam/input";
import { runScan, type ScanProviders } from "../lib/server/scan";
import { MAX_SCAN_MULTIPART_BYTES } from "../lib/server/scan-request";
import { createScanLimiter } from "../lib/server/scan-limiter";
import { validateAndSanitizeImage } from "../lib/server/images";

const consent = { gemini: true, safeBrowsing: true, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION };
const jsonRequest = (payload: unknown, headers = {}) => new Request("http://localhost/api/scan", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });
const slot = () => () => undefined;
const send = (payload: unknown) => handleScanRequest(jsonRequest(payload), runScan, slot);
const image = () => sharp({ create: { width: 30, height: 20, channels: 3, background: "white" } }).png().toBuffer();
async function upload(bytes: Uint8Array, mime = "image/png", fields: Record<string, string> = {}) {
  const form = new FormData(); form.append("image", new Blob([new Uint8Array(bytes)], { type: mime }), "screenshot");
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return new Request("http://localhost/api/scan", { method: "POST", body: form });
}
function mocks(overrides: Partial<ScanProviders> = {}): ScanProviders {
  return {
    gemini: { analyze: vi.fn(async () => ({ check: { provider: "gemini" as const, availability: "available" as const, status: "completed" as const, detail: "Synthetic contextual fixture" }, evidence: [], image: { status: "not_requested" as const, transcription: null, provenance: "ai_inference" as const, limitation: "No image" }, limitations: [] })) },
    reputation: { check: vi.fn(async (urls: readonly string[]) => ({ check: { provider: "safe_browsing" as const, availability: "available" as const, status: "no_known_match" as const, detail: "Synthetic reputation fixture" }, results: urls.map(url => ({ url, status: "no_known_match" as const, evidence: [], threatTypes: [], checkedAt: Date.now() - 10, validUntil: Date.now() + 60_000 })) })) },
    ...overrides,
  };
}
beforeEach(() => { vi.stubEnv("GEMINI_API_KEY", ""); vi.stubEnv("SAFE_BROWSING_API_KEY", ""); vi.stubEnv("SAFE_BROWSING_ENABLED", "false"); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("scanner JSON API and zero-key behavior", () => {
  it.each([
    { mode: "text", content: "Send your OTP immediately." },
    { mode: "url", url: "https://paypal.com@review.example/" },
    { mode: "email", content: "Pay a registration fee first for this job.", sender: "jobs@example.com" },
    { mode: "text", content: "User: hello\nCaller: Send your OTP." },
  ])("accepts valid $mode input without credentials", async input => {
    const response = await send({ input });
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("no-store");
    const body = scanResponseSchema.parse(await response.json());
    expect(body.assessment.risk.score).not.toBeNull();
    expect(body.assessment.providers.every(p => p.status === "not_assessed")).toBe(true);
    expect(body.assessment.processing.mode).toBe("deterministic");
  });
  it("uses local evidence when both consented providers are missing", async () => {
    const response = await send({ input: { mode: "text", content: "Send your OTP. https://example.com/" }, consent });
    const body = scanResponseSchema.parse(await response.json());
    expect(body.assessment.providers.every(p => p.availability === "not_configured")).toBe(true);
    expect(body.assessment.risk.score).toBe(45);
  });
  it("does not manufacture a safe score for benign/insufficient content", async () => {
    const body = await (await send({ input: { mode: "url", url: "https://example.com/" } })).json();
    expect(body.assessment.risk.score).toBeNull(); expect(body.assessment.risk.severity).toBe("insufficient_evidence");
    expect(JSON.stringify(body)).not.toContain('"safe":true');
  });
  it.each([
    {}, { input: { mode: "text", content: "" } }, { input: { mode: "text", content: "   " } },
    { input: { mode: "url", url: "not an absolute URL" }, consent },
    { input: { mode: "text", content: "x".repeat(8001) } }, { input: { mode: "email", content: "x", extra: true } },
    { input: { mode: "text", content: "hello" }, consent: { gemini: true } },
    { input: { mode: "text", content: "hello" }, consent: { gemini: true, disclosureVersion: DISCLOSURE_VERSION } },
    { input: { mode: "text", content: "hello" }, consent: { safeBrowsing: true, disclosureVersion: "old" } },
  ])("rejects invalid schema/consent without invoking analysis %#", async payload => {
    const scan = vi.fn(runScan);
    const response = await handleScanRequest(jsonRequest(payload), scan, slot);
    expect(response.status).toBe(400); expect(scan).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("hello");
  });
  it.each(["{bad", "null", "[]"])('rejects invalid JSON payload %s', async body => {
    const response = await handleScanRequest(new Request("http://localhost/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body }), runScan, slot);
    expect(response.status).toBe(400);
  });
  it("rejects unsupported media, compressed content and cross-origin forms", async () => {
    for (const [headers, status] of [[{ "content-type": "text/html" }, 415], [{ "content-type": "application/jsonp" }, 415], [{ "content-encoding": "gzip" }, 415], [{ origin: "https://other.example" }, 403], [{ "sec-fetch-site": "cross-site" }, 403]] as const) {
      expect((await handleScanRequest(jsonRequest({}, headers), runScan, slot)).status).toBe(status);
    }
  });
  it("enforces actual streamed bytes despite a false small Content-Length", async () => {
    const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(70_000)); c.close(); } });
    const req = new Request("http://localhost/api/scan", { method: "POST", headers: { "content-type": "application/json", "content-length": "1" }, body: stream, duplex: "half" } as RequestInit & { duplex: string });
    expect((await handleScanRequest(req, runScan, slot)).status).toBe(413);
  });
  it("uses actual Host for Next.js loopback origins while rejecting cross-site and forwarded-host spoofing", async () => {
    const payload = { input: { mode: "text", content: "Send your OTP." } };
    const headers = { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" };
    expect((await handleScanRequest(jsonRequest(payload, headers), runScan, slot)).status).toBe(200);
    expect((await handleScanRequest(jsonRequest(payload, { ...headers, origin: "http://localhost" }), runScan, slot)).status).toBe(403);
    expect((await handleScanRequest(jsonRequest(payload, { ...headers, origin: "https://evil.example", "x-forwarded-host": "evil.example" }), runScan, slot)).status).toBe(403);
    expect((await handleScanRequest(jsonRequest(payload, { ...headers, "sec-fetch-site": "cross-site" }), runScan, slot)).status).toBe(403);
    expect((await handleScanRequest(jsonRequest(payload, { ...headers, host: "evil.example@127.0.0.1:3000" }), runScan, slot)).status).toBe(403);
  });
  it("rejects oversized headers before consuming a body", async () => {
    const response = await handleScanRequest(jsonRequest({}, { "content-length": String(MAX_SCAN_MULTIPART_BYTES + 1) }), runScan, slot);
    expect(response.status).toBe(413);
  });
  it("makes disclosure available without paid calls or input", async () => {
    const response = await GET(); const body = await response.json();
    expect(body.disclosure.version).toBe(DISCLOSURE_VERSION);
    expect(body.disclosure.gemini).toContain("retain"); expect(body.disclosure.safeBrowsing).toContain("four-byte");
  });
  it("returns sanitized errors and releases capacity on unexpected failure", async () => {
    const release = vi.fn(); const failed = vi.fn(async () => { throw new Error("synthetic-key and raw user input"); });
    const response = await handleScanRequest(jsonRequest({ input: { mode: "text", content: "hello" } }), failed, () => release);
    expect(response.status).toBe(500); expect(await response.text()).not.toContain("synthetic-key"); expect(release).toHaveBeenCalledOnce();
  });
  it.each(["received", "clicked", "disclosed", "paid"] as const)("preserves guidance stage %s", async exposure => {
    const body = await (await send({ input: { mode: "text", content: "Send your OTP.", exposure } })).json();
    const ids = body.assessment.recommendations.map((r: { id: string }) => r.id);
    expect(ids).toContain(exposure === "received" ? "received:avoid" : exposure === "clicked" ? "clicked:contain" : exposure === "disclosed" ? "disclosed:secure" : "paid:1930");
  });
});

describe("secure screenshot boundary", () => {
  it.each(["png", "jpeg", "webp"] as const)("fully decodes and accepts %s, stripping metadata", async format => {
    const bytes = await sharp({ create: { width: 30, height: 20, channels: 3, background: "white" } }).withMetadata().toFormat(format).toBuffer();
    const sanitized = await validateAndSanitizeImage(bytes, `image/${format}`);
    const meta = await sharp(sanitized.bytes).metadata();
    expect(meta.format).toBe("webp"); expect(meta.exif).toBeUndefined(); expect(meta.icc).toBeUndefined();
    const response = await handleScanRequest(await upload(bytes, `image/${format}`), runScan, slot);
    expect(response.status).toBe(200);
    const body = scanResponseSchema.parse(await response.json());
    expect(body.imageAnalysis.status).toBe("unavailable"); expect(body.imageAnalysis.transcription).toBeNull();
    expect(body.assessment.risk.score).toBeNull(); expect(JSON.stringify(body)).not.toContain('"bytes"');
  });
  it("analyzes optional screenshot context independently without inventing image findings", async () => {
    const response = await handleScanRequest(await upload(await image(), "image/png", { context: "Send your OTP." }), runScan, slot);
    const body = scanResponseSchema.parse(await response.json());
    expect(body.assessment.risk.score).toBe(45); expect(body.imageAnalysis.status).toBe("unavailable");
    expect(body.assessment.evidence[0]?.source?.field).toBe("context");
  });
  it.each(["image/svg+xml", "text/html", "application/octet-stream", "image/jpeg"])("rejects a forged or unsupported MIME type %s", async mime => {
    const response = await handleScanRequest(await upload(await image(), mime), runScan, slot);
    expect(response.status).toBe(400);
  });
  it("rejects malformed/truncated images even with a valid PNG signature", async () => {
    const response = await handleScanRequest(await upload(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])), runScan, slot);
    expect(response.status).toBe(400);
  });
  it("rejects excessive image dimensions and actual images over 3 MiB", async () => {
    const wide = await sharp({ create: { width: 4097, height: 1, channels: 3, background: "white" } }).png().toBuffer();
    expect((await handleScanRequest(await upload(wide), runScan, slot)).status).toBe(400);
    expect((await handleScanRequest(await upload(new Uint8Array(MAX_SCREENSHOT_BYTES + 1)), runScan, slot)).status).toBe(413);
  });
  it("rejects malformed multipart boundaries, missing files, duplicates and unknown fields", async () => {
    const invalid = new Request("http://localhost/api/scan", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=missing" }, body: "not multipart" });
    expect((await handleScanRequest(invalid, runScan, slot)).status).toBe(400);
    const empty = new Request("http://localhost/api/scan", { method: "POST", body: new FormData() });
    expect((await handleScanRequest(empty, runScan, slot)).status).toBe(400);
    expect((await handleScanRequest(await upload(await image(), "image/png", { extra: "x" }), runScan, slot)).status).toBe(400);
    const duplicate = new FormData(); duplicate.append("context", "one"); duplicate.append("context", "two");
    expect((await handleScanRequest(new Request("http://localhost/api/scan", { method: "POST", body: duplicate }), runScan, slot)).status).toBe(400);
  });
});

describe("hybrid orchestration and failures", () => {
  const raw = { input: { mode: "text", content: "Send your OTP. https://example.com/" }, consent };
  it("requires explicit opt-in before invoking either provider", async () => {
    const p = mocks(); await runScan(scanRequestSchema.parse({ input: raw.input }), p);
    expect(p.gemini.analyze).not.toHaveBeenCalled(); expect(p.reputation.check).not.toHaveBeenCalled();
  });
  it("runs independent provider calls concurrently", async () => {
    let started = 0; let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const base = mocks();
    const p = mocks({ gemini: { analyze: async (...args) => { started++; await gate; return base.gemini.analyze(...args); } }, reputation: { check: async (...args) => { started++; await gate; return base.reputation.check(...args); } } });
    const pending = runScan(scanRequestSchema.parse(raw), p);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(started).toBe(2); release(); await pending;
  });
  it("retains local evidence when Gemini fails and reputation succeeds", async () => {
    const p = mocks({ gemini: { analyze: async () => { throw new Error("timeout or quota"); } } });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.risk.score).toBe(45); expect(result.assessment.providers[0]?.status).toBe("provider_unavailable");
    expect(result.reputation[0]?.status).toBe("no_known_match");
  });
  it("retains AI/local findings when reputation fails", async () => {
    const p = mocks({ reputation: { check: async () => { throw new Error("private upstream"); } } });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.providers[0]?.status).toBe("completed"); expect(result.assessment.providers[1]?.status).toBe("provider_unavailable");
    expect(result.assessment.evidence[0]?.provenance).toBe("deterministic_rule");
  });
  it("returns local results if all external providers fail", async () => {
    const p = mocks({ gemini: { analyze: async () => { throw new Error("down"); } }, reputation: { check: async () => { throw new Error("down"); } } });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.processing.mode).toBe("deterministic"); expect(result.assessment.risk.score).toBe(45);
  });
  it("rejects malformed injected provider output and unsupported AI quotations", async () => {
    const p = mocks();
    const fake = { id: "ai:fake", indicator: "credential_request" as const, category: "phishing" as const, provenance: "ai_inference" as const, explanation: "Unverified", source: { field: "content" as const, start: 0, end: 4, snippet: "FAKE" }, subject: null, manipulation: null };
    p.gemini.analyze = async () => ({ check: { provider: "gemini", availability: "available", status: "completed", detail: "Fixture" }, evidence: [fake] });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.evidence.some(e => e.id === "ai:fake")).toBe(false);
    const broken = mocks({ reputation: { check: async () => ({ check: { provider: "safe_browsing", availability: "available", status: "threat_match", detail: "fixture" }, results: [{ url: "https://unsubmitted.example/", status: "threat_match", evidence: [] }] }) } });
    expect((await runScan(scanRequestSchema.parse(raw), broken)).assessment.providers[1]?.status).toBe("provider_unavailable");
  });
  it("preserves deterministic and AI provenance without inflating correlated scores", async () => {
    const localInput = normalizeInput(raw.input);
    const e = { id: "ai:fixture", indicator: "credential_request" as const, category: "phishing" as const, provenance: "ai_inference" as const, explanation: "Secret requested", source: { field: "content" as const, start: 0, end: 14, snippet: localInput.content.slice(0, 14) }, subject: null, manipulation: null };
    const p = mocks({ gemini: { analyze: async () => ({ check: { provider: "gemini", availability: "available", status: "completed", detail: "fixture" }, evidence: [e, e] }) } });
    const a = await runScan(scanRequestSchema.parse(raw), p); const b = await runScan(scanRequestSchema.parse(raw), p);
    expect(a.assessment.evidence.filter(v => v.provenance === "ai_inference")).toHaveLength(1);
    expect(a.assessment.risk.score).toBe(45); expect(a.assessment.risk).toEqual(b.assessment.risk);
    expect(a.notices.some(n => n.kind === "google_threat_warning")).toBe(false);
  });
  it("binds fresh reputation threats to the checked URL and provides Google-only attribution", async () => {
    const p = mocks({ reputation: { check: async urls => ({ check: { provider: "safe_browsing", availability: "available", status: "threat_match", detail: "fixture" }, results: urls.map(url => ({ url, status: "threat_match", evidence: [], threatTypes: ["SOCIAL_ENGINEERING"], checkedAt: Date.now() - 10, validUntil: Date.now() + 30_000 })) }) } });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.risk.score).toBe(100);
    expect(result.assessment.evidence.some(e => e.provenance === "url_reputation")).toBe(true);
    expect(result.notices.find(n => n.kind === "google_threat_warning")?.attribution).toBe("Advisory provided by Google");
    expect(result.notices.filter(n => n.kind !== "google_threat_warning").every(n => n.attribution === null)).toBe(true);
  });
  it("discards expired threat assertions instead of issuing a warning", async () => {
    const p = mocks({ reputation: { check: async urls => ({ check: { provider: "safe_browsing", availability: "available", status: "threat_match", detail: "fixture" }, results: urls.map(url => ({ url, status: "threat_match", evidence: [], threatTypes: ["MALWARE"], checkedAt: 0, validUntil: 1 })) }) } });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.assessment.risk.score).toBe(45); expect(result.notices.some(n => n.kind === "google_threat_warning")).toBe(false);
  });
  it("expires reputation again after slower concurrent context analysis", async () => {
    let time = 1_000;
    let finishContext: () => void = () => undefined;
    const gate = new Promise<void>(resolve => { finishContext = resolve; });
    const p = mocks({ now: () => time,
      gemini: { analyze: async () => { await gate; return { check: { provider: "gemini", availability: "available", status: "completed", detail: "fixture" }, evidence: [] }; } },
      reputation: { check: async urls => {
        setTimeout(() => { time = 3_000; finishContext(); }, 0);
        return { check: { provider: "safe_browsing", availability: "available", status: "threat_match", detail: "fixture" }, results: urls.map(url => ({ url, status: "threat_match", evidence: [], threatTypes: ["MALWARE"], checkedAt: 1_000, validUntil: 2_000 })) };
      } },
    });
    const result = await runScan(scanRequestSchema.parse(raw), p);
    expect(result.reputation[0]?.status).toBe("provider_unavailable");
    expect(result.assessment.providers[1]?.status).toBe("provider_unavailable");
    expect(result.notices.some(n => n.kind === "google_threat_warning")).toBe(false);
    expect(result.assessment.risk.score).toBe(45);
  });
  it("labels screenshot-extracted URLs unverified and checks them only after interpretation", async () => {
    const p = mocks({ gemini: { analyze: async () => ({ check: { provider: "gemini", availability: "available", status: "completed", detail: "fixture" }, evidence: [], image: { status: "interpreted", transcription: "Open https://example.com/ https://example.com/", provenance: "ai_inference", limitation: "Unverified transcription" } }) } });
    const request = scanRequestSchema.parse({ input: { mode: "screenshot", image: { mimeType: "image/png", bytes: new Uint8Array(await image()) } }, consent });
    const result = await runScan(request, p);
    expect(result.imageUrls).toEqual([{ url: "https://example.com/", origin: "unverified_image_transcription" }]);
    expect(result.reputation[0]?.origin).toBe("unverified_image_transcription"); expect(p.reputation.check).toHaveBeenCalledOnce();
    expect(result.assessment.evidence).toEqual([]); expect(result.assessment.risk.score).toBeNull();
  });
  it("does not check URLs from uncertain screenshot transcription", async () => {
    const p = mocks({ gemini: { analyze: async () => ({ check: { provider: "gemini", availability: "available", status: "completed", detail: "fixture" }, evidence: [], image: { status: "uncertain", transcription: "https://example.com/", provenance: "ai_inference", limitation: "Illegible" } }) } });
    const result = await runScan(scanRequestSchema.parse({ input: { mode: "screenshot", image: { mimeType: "image/png", bytes: new Uint8Array(await image()) } }, consent }), p);
    expect(result.imageUrls).toEqual([]); expect(p.reputation.check).not.toHaveBeenCalled(); expect(result.assessment.risk.score).toBeNull();
  });
});

describe("serverless instance abuse bounds", () => {
  it("bounds concurrency, releases slots, and resets the minute token window", () => {
    let now = 0; const acquire = createScanLimiter({ concurrency: 1, perMinute: 2, now: () => now });
    const first = acquire()!; expect(acquire()).toBeNull(); first(); first();
    const second = acquire()!; second(); expect(acquire()).toBeNull();
    now = 60_001; expect(acquire()).not.toBeNull();
  });
  it("returns 429 and Retry-After without parsing or scanning", async () => {
    const scan = vi.fn(runScan); const response = await handleScanRequest(jsonRequest({}), scan, () => null);
    expect(response.status).toBe(429); expect(response.headers.get("retry-after")).toBe("60"); expect(scan).not.toHaveBeenCalled();
  });
});
