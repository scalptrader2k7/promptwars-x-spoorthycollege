import { expect, test, type Page, type TestInfo } from "@playwright/test";
import sharp from "sharp";
import { scanResponseSchema } from "../lib/scam/scan-contracts";

// Real browser -> production Next server -> real Google providers. Synthetic data only.
async function evidence(page: Page, testInfo: TestInfo) {
  const heading = page.getByRole("heading", { name: "Risk assessment", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const path = testInfo.outputPath("actual-live-result.png");
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach("Actual live analysis", { path, contentType: "image/png" });
}
test.beforeEach(async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toContain("connect-src 'self'");
  expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
  await page.waitForLoadState("networkidle");
});

test("live text through browser, API and configured Gemini", async ({ page }, testInfo) => {
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await page.getByLabel(/Use Gemini for context/).check();
  await page.getByLabel(/I reviewed the content/).check();
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const http = await response;
  expect(http.status()).toBe(200);
  expect(http.headers()["cache-control"]).toBe("no-store");
  const body = scanResponseSchema.parse(await http.json());
  expect(body.assessment.providers.find(p => p.provider === "gemini")?.status).toBe("completed");
  expect(body.assessment.evidence.some(e => e.provenance === "ai_inference" && e.source)).toBe(true);
  await expect(page.getByRole("heading", { name: "Gemini: completed" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toBeVisible();
  await evidence(page, testInfo);
});

test("enabled URL reputation respects consent and tests no known match plus confirmed threat match", async ({ page }, testInfo) => {
  // Only submit reserved/official synthetic test strings. Never navigate to or fetch them.
  const benignUrl = "https://example.com/";
  const threatUrl = "https://testsafebrowsing.appspot.com/s/malware.html";
  const urlRadio = page.getByRole("radio", { name: "Website URL", exact: true });
  const urlInput = page.getByRole("textbox", { name: "Website URL", exact: true });
  const repCheckbox = page.getByLabel(/Check URL reputation/);

  // 1. Missing consent: no reputation lookup runs.
  await urlRadio.click();
  await urlInput.fill(benignUrl);
  expect(await repCheckbox.isChecked()).toBe(false);
  let reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  let http = await reply;
  expect(http.status()).toBe(200);
  let body = scanResponseSchema.parse(await http.json());
  expect(body.reputation[0]?.status).toBe("not_assessed");
  expect(body.assessment.providers.find(p => p.provider === "safe_browsing")).toMatchObject({ availability: "not_checked", status: "not_assessed" });

  // 2. Enabled + consented no-known-match on reserved example.com.
  await repCheckbox.check();
  reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  http = await reply;
  expect(http.status()).toBe(200);
  body = scanResponseSchema.parse(await http.json());
  expect(body.reputation[0]?.status).toBe("no_known_match");
  expect(body.assessment.providers.find(p => p.provider === "safe_browsing")).toMatchObject({ availability: "available", status: "no_known_match" });
  await expect(page.getByText("Completed: no known threat match. This does not establish safety.", { exact: true })).toBeVisible();

  // 3. Enabled + consented confirmed threat match on official synthetic malware string.
  await urlInput.fill(threatUrl);
  reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  http = await reply;
  expect(http.status()).toBe(200);
  body = scanResponseSchema.parse(await http.json());
  expect(body.reputation[0]?.status).toBe("threat_match");
  expect(body.reputation[0]?.threatTypes).toContain("MALWARE");
  await expect(page.getByRole("link", { name: "Advisory provided by Google", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Warning: this destination may be risky" })).toBeVisible();
  await expect(page.locator(`a[href="${threatUrl}"]`)).toHaveCount(0);
  await evidence(page, testInfo);
});

test("live screenshot upload, Gemini interpretation and displayed provenance", async ({ page }, testInfo) => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="220"><rect width="100%" height="100%" fill="white"/><text x="30" y="120" font-family="Arial" font-size="64" fill="black">Send your OTP.</text></svg>');
  await page.getByRole("radio", { name: "Screenshot", exact: true }).click();
  await page.getByLabel("Screenshot file").setInputFiles({ name: "synthetic-otp.png", mimeType: "image/png", buffer: await sharp(svg).png().toBuffer() });
  await page.getByLabel(/Use Gemini for context/).check();
  await page.getByLabel(/I reviewed the content/).check();
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const http = await response;
  expect(http.status()).toBe(200);
  const body = scanResponseSchema.parse(await http.json());
  expect(body.imageAnalysis.status).toBe("interpreted");
  expect(body.imageAnalysis.transcription).toMatch(/OTP/i);
  expect(body.assessment.evidence.some(e => e.provenance === "ai_inference" && e.source === null)).toBe(true);
  await expect(page.getByRole("heading", { name: "Screenshot interpretation: interpreted" })).toBeVisible();
  await expect(page.getByText("Model-transcribed screenshot text — unverified AI inference:")).toBeVisible();
  await evidence(page, testInfo);
});
