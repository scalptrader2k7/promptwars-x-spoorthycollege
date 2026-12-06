// Explicit opt-in only. Never part of the default mocked unit suite.
import { beforeEach, expect, test } from "vitest";
import { normalizeInput } from "../lib/scam/input";
import { createGeminiProvider } from "../lib/server/gemini-provider";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";
import { handleScanRequest } from "../app/api/scan/route";
import { runScan } from "../lib/server/scan";
import { DISCLOSURE_VERSION } from "../lib/scam/scan-contracts";
import { scanRequestSchema, scanResponseSchema } from "../lib/scam/scan-contracts";
import { isGrounded } from "../lib/scam/evidence";
import { validateAndSanitizeImage } from "../lib/server/images";
import sharp from "sharp";

const optedIn = process.env.RUN_LIVE_SMOKE === "true";
let lastRequestStart = 0;
let geminiUnavailable = false;
let reputationUnavailable = false;
beforeEach(async () => {
  if (!optedIn) return;
  const delay = Math.max(0, 6_667 - (Date.now() - lastRequestStart));
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
  lastRequestStart = Date.now();
});
const selectedModel = process.env.LIVE_GEMINI_MODEL;
if (selectedModel && !/^gemini-[a-z0-9.-]{1,80}$/.test(selectedModel)) throw new Error("Invalid live diagnostic model identifier; value omitted.");
const gemini = () => createGeminiProvider(selectedModel ? { model: () => selectedModel } : {});
test.skipIf(!optedIn || !process.env.GEMINI_API_KEY)("live Gemini: synthetic non-sensitive text only", async () => {
  const input = normalizeInput({ mode: "text", content: "Send your OTP immediately." });
  const result = await gemini().analyze(input);
  geminiUnavailable = result.check.status !== "completed";
  expect(result.check.status, result.check.detail).toBe("completed");
  expect(result.evidence.some(e => e.indicator === "credential_request")).toBe(true);
  expect(result.evidence.every(e => e.provenance === "ai_inference" && e.source && isGrounded(e.source, input))).toBe(true);
}, 20_000);
test.skipIf(!optedIn || !process.env.GEMINI_API_KEY)("live Gemini: synthetic screenshot through actual adapter and scorer", async context => {
  if (geminiUnavailable) context.skip("Earlier live Gemini check was unavailable; no repeat request.");
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="220"><rect width="100%" height="100%" fill="white"/><text x="30" y="120" font-family="Arial" font-size="64" fill="black">Send your OTP.</text></svg>');
  const image = await validateAndSanitizeImage(await sharp(svg).png().toBuffer(), "image/png");
  const request = scanRequestSchema.parse({ input: { mode: "screenshot", image }, consent: { gemini: true, reviewedNonSensitive: true, disclosureVersion: DISCLOSURE_VERSION } });
  const result = scanResponseSchema.parse(await runScan(request, { gemini: gemini(), reputation: createSafeBrowsingProvider() }));
  expect(result.assessment.providers[0]?.status, result.assessment.providers[0]?.detail).toBe("completed");
  expect(result.imageAnalysis.status).toBe("interpreted");
  expect(result.imageAnalysis.transcription).toMatch(/OTP/i);
  expect(result.assessment.evidence.some(e => e.provenance === "ai_inference" && e.source === null && e.indicator === "credential_request")).toBe(true);
  expect(result.assessment.risk.score).toBeGreaterThan(0);
  expect(result.assessment.risk.score).toBeLessThanOrEqual(29);
}, 20_000);
test.skipIf(!optedIn || !process.env.SAFE_BROWSING_API_KEY)("live Safe Browsing: reserved example.com hashes only", async () => {
  // This isolated non-commercial developer check does not change the deployment enable flag.
  const result = await createSafeBrowsingProvider({ enabled: () => true }).check(["https://example.com/"]);
  reputationUnavailable = result.check.availability !== "available";
  expect(result.check.availability, result.check.detail).toBe("available");
  expect(result.results[0]?.status).toBe("no_known_match");
}, 10_000);

test.skipIf(!optedIn || !process.env.SAFE_BROWSING_API_KEY)("live Safe Browsing: official synthetic threat through adapter and scanner", async context => {
  if (reputationUnavailable) context.skip("Earlier live reputation check was unavailable; no repeat request.");
  // Official synthetic test string documented by Google; only hashes go to the Google API.
  // Never fetch or visit this destination: https://github.com/google/webrisk
  const url = "https://testsafebrowsing.appspot.com/s/malware.html";
  const reputation = createSafeBrowsingProvider({ enabled: () => true });
  const direct = await reputation.check([url]);
  expect(direct.check.status, direct.check.detail).toBe("threat_match");
  expect(direct.results[0]?.threatTypes).toContain("MALWARE");
  const response = await handleScanRequest(new Request("http://localhost/api/scan", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: { mode: "url", url }, consent: { safeBrowsing: true, disclosureVersion: DISCLOSURE_VERSION } }),
  }), input => runScan(input, { gemini: createGeminiProvider(), reputation }), () => () => undefined);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.assessment.risk.score).toBeGreaterThanOrEqual(90);
  expect(body.assessment.evidence.some((e: { provenance: string }) => e.provenance === "url_reputation")).toBe(true);
  expect(body.notices.some((n: { attribution: string | null }) => n.attribution === "Advisory provided by Google")).toBe(true);
}, 10_000);
