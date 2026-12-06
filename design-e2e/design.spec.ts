import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SCENARIO } from "../tests/fixtures/progression";
import { scanResponseSchema, type ScanResponse } from "../lib/scam/scan-contracts";
import { runSchema } from "../lib/benchmark/contracts";

const output = "artifacts/phase102/design";
const measured = runSchema.parse(JSON.parse(readFileSync("benchmark/results/public.json", "utf8")));
const completed = measured.rows.filter(row => row.providerStatus === "completed").length;
const failed = measured.rows.filter(row => ["error", "interrupted"].includes(row.providerStatus)).length;
const unexecuted = measured.rows.filter(row => row.providerStatus === "not_requested").length;
const evaluationStatus = `${completed === measured.rows.length ? "Complete" : "Incomplete"} evaluation: ${completed} provider cases completed, ${failed} failed, ${unexecuted} unexecuted.`;
test.beforeAll(() => mkdirSync(output, { recursive: true }));
async function capture(page: Page, name: string, fullPage = true) {
  await page.screenshot({ path: `${output}/${name}.png`, fullPage });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function scan(page: Page, content: string) {
  await page.getByLabel("Message or suspicious text").fill(content);
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const reply = await response;
  expect(reply.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toBeFocused();
  return scanResponseSchema.parse(await reply.json());
}

for (const [width, height] of [[1920,1080],[1440,900],[768,1024],[390,844]] as const) {
  test(`shell, scanner and benchmark preserve layout, contrast and navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/"); await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: "Scanner", exact: true })).toHaveAttribute("aria-current", "page");
    for (const checkbox of await page.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await capture(page, `scanner-${width}`, false);
    await page.getByRole("link", { name: "View measured detection benchmark" }).click();
    await expect(page.getByRole("heading", { name: "Measured detection performance" })).toBeVisible();
    await expect(page.getByText(evaluationStatus, { exact: true })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await capture(page, `benchmark-${width}`, width === 1440 || width === 390);
  });
}

test("real local high-risk analysis, DNA, timeline and trust remain coherent and keyboard operable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/"); await page.waitForLoadState("networkidle");
  await page.getByLabel("Message or suspicious text").fill("Urgent: your bank account will be blocked. Send your OTP immediately.");
  await capture(page, "scanner-populated", false);
  const result = await scan(page, "Urgent: your bank account will be blocked. Send your OTP immediately.");
  expect(result.assessment.risk.score).toBe(70);
  await expect(page.getByText("70 / 100", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Immediate recommended action" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await capture(page, "high-risk", true);
  await page.getByRole("region", { name: "Scam DNA", exact: true }).screenshot({ path: `${output}/scam-dna.png` });
  const checklist = page.getByRole("region", { name: "Trust verification checklist" });
  const checkbox = checklist.getByRole("checkbox").first();
  await checkbox.focus(); await page.keyboard.press("Space"); await expect(checkbox).toBeChecked();
  await expect(page.getByText("70 / 100", { exact: true })).toBeVisible();
  await checklist.screenshot({ path: `${output}/trust-verification.png` });
  const next = await scan(page, SCENARIO);
  expect(next.assessment.progressionTimeline?.turns).toHaveLength(7);
  await expect(page.getByText(/Earliest recommended intervention: Turn 5/)).toBeVisible();
  await page.getByRole("region", { name: "Conversation progression" }).screenshot({ path: `${output}/progression-timeline.png` });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("null-score states, loading and recoverable errors use labelled safe UI fixtures without providers", async ({ page, request }) => {
  const content = "The college library will close at 5 pm on Friday. Please return borrowed books at the desk. No payment or account details are required.";
  const reply = await request.post("/api/scan", { data: { input: { mode: "text", content }, consent: { gemini: false, safeBrowsing: false } } });
  const insufficient = scanResponseSchema.parse(await reply.json());
  const reviewed: ScanResponse = structuredClone(insufficient);
  reviewed.assessment.risk = { ...reviewed.assessment.risk, status: "no_indicators", severity: "low", score: null };
  reviewed.assessment.providers[0] = { provider: "gemini", status: "completed", availability: "available", detail: "Visual testing fixture; no provider call." };
  reviewed.assessment.contextReview = { status: "assessable", source: { field: "content", start: 0, end: content.length, snippet: content }, provenance: "ai_inference" };
  scanResponseSchema.parse(reviewed);
  let response = reviewed;
  await page.route("**/api/scan", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(response) }));
  await page.goto("/"); await page.waitForLoadState("networkidle");
  await scan(page, content);
  await expect(page.getByText("No numerical index assigned", { exact: true })).toBeVisible();
  await capture(page, "low-detected-risk-fixture");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  response = insufficient;
  await scan(page, content);
  await expect(page.getByText("No score available", { exact: true })).toBeVisible();
  await capture(page, "insufficient-evidence");
  await page.unroute("**/api/scan");
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/scan", async route => { await held; await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Temporarily unavailable. Try again." }) }); });
  await page.getByLabel("Message or suspicious text").fill(content);
  const started = page.waitForRequest(r => r.url().endsWith("/api/scan"));
  await page.getByRole("button", { name: "Analyze", exact: true }).click(); await started;
  await expect(page.getByRole("button", { name: "Analyzing…" })).toBeDisabled();
  await capture(page, "loading-fixture"); release();
  await expect(page.locator("#input-error")).toBeVisible();
  await expect(page.locator("#input-error")).toBeFocused();
  await capture(page, "error-fixture");
});

test("mobile upload, native input navigation and reduced motion preserve consent and clear behavior", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/"); await page.waitForLoadState("networkidle");
  const message = page.getByRole("radio", { name: "Message", exact: true });
  await message.focus(); await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Website URL", exact: true })).toBeChecked();
  await page.getByRole("radio", { name: "Screenshot", exact: true }).check();
  const buffer = await sharp({ create: { width: 640, height: 320, channels: 3, background: "#201C32" } }).png().toBuffer();
  await page.getByLabel("Screenshot file").setInputFiles({ name: "synthetic-test.png", mimeType: "image/png", buffer });
  await expect(page.getByAltText(/Selected screenshot preview/)).toBeVisible();
  await capture(page, "screenshot-upload-mobile");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Clear / new scan" }).click();
  await expect(message).toBeChecked();
  for (const checkbox of await page.getByRole("checkbox").all()) await expect(checkbox).not.toBeChecked();
});
