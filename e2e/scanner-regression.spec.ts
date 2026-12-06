import { networkInterfaces } from "node:os";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import sharp from "sharp";
import { scanResponseSchema } from "../lib/scam/scan-contracts";

const lanAddress = Object.values(networkInterfaces()).flatMap(entries => entries ?? []).find(entry => entry.family === "IPv4" && !entry.internal)?.address;
const hosts = [...new Set(["localhost", "127.0.0.1", ...(lanAddress ? [lanAddress] : [])])];

function watchBrowser(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && !message.text().includes("404 (Not Found)")) errors.push(message.text());
    if (message.type() === "warning" && /hydrat|fdprocessedid/i.test(message.text())) errors.push(message.text());
  });
  page.on("websocket", socket => socket.on("socketerror", error => errors.push(String(error))));
  page.on("response", response => {
    if (response.status() >= 400 && new URL(response.url()).pathname !== "/favicon.ico") errors.push(`HTTP ${response.status()} ${new URL(response.url()).pathname}`);
  });
  return errors;
}

async function analyze(page: Page, testInfo: TestInfo, name: string) {
  const response = page.waitForResponse(r => new URL(r.url()).pathname === "/api/scan" && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const http = await response;
  expect(http.status()).toBe(200);
  const result = scanResponseSchema.parse(await http.json());
  expect(result.assessment.providers.every(provider => provider.status === "not_assessed")).toBe(true);
  const heading = page.getByRole("heading", { name: "Risk assessment", exact: true });
  // Visibility alone accepts content outside the viewport. No helper scroll here.
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.getByText(result.assessment.risk.score === null ? "No score available" : `${result.assessment.risk.score} / 100`, { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
  await testInfo.attach(`${name} actual result`, { path: testInfo.outputPath(`${name}.png`), contentType: "image/png" });
  return result;
}

for (const host of hosts) {
  test(`normal UI hydrates, submits and loads an example at ${host}`, async ({ page, baseURL }, testInfo) => {
    const errors = watchBrowser(page);
    const url = new URL(baseURL!);
    url.hostname = host;
    await page.goto(url.href);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[fdprocessedid]")).toHaveCount(0);
    await expect(page.locator("[data-issues-open]")).toHaveCount(0);
    const input = page.getByLabel("Message or suspicious text");
    await input.pressSequentially("Send your OTP immediately.", { delay: 10 });
    await analyze(page, testInfo, "manual-phishing");
    await page.getByText("Try a synthetic example", { exact: true }).click();
    await page.getByRole("button", { name: "Employment advance fee", exact: true }).click();
    await expect(input).toHaveValue(/Pay a registration fee/);
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
    await analyze(page, testInfo, "job-example");
    expect(errors).toEqual([]);
  });
}

test("all manual modes, owner-like text, every synthetic example and reset use the real pipeline", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const errors = watchBrowser(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const [name, content] of [
    ["manual-phishing", "Send your OTP immediately."],
    ["legitimate", "The college library closes at 5 pm on Friday."],
    ["fake-job", "Guaranteed job. Pay a registration fee before the interview."],
    ["owner-like-unclear-text", "gpay tax smt"],
  ]) {
    await page.getByLabel("Message or suspicious text").fill(content!);
    const result = await analyze(page, testInfo, name!);
    expect(result.assessment.input.content).toBe(content);
  }
  await page.getByRole("radio", { name: "Website URL", exact: true }).click();
  await page.getByRole("textbox", { name: "Website URL", exact: true }).fill("https://sbi.login.secure.verify.example.com/kyc");
  expect((await analyze(page, testInfo, "website-url")).assessment.input.mode).toBe("url");
  await page.getByRole("radio", { name: "Email", exact: true }).click();
  await page.getByLabel("Email body").fill("Send your OTP immediately.");
  await page.getByLabel("Optional sender").fill("Synthetic bank <notice@example.com>");
  expect((await analyze(page, testInfo, "email")).assessment.input.sender).toBe("Synthetic bank <notice@example.com>");
  await page.getByRole("radio", { name: "Screenshot", exact: true }).click();
  await page.getByLabel("Screenshot file").setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: await sharp({ create: { width: 20, height: 20, channels: 3, background: "white" } }).png().toBuffer() });
  await page.getByLabel("Optional screenshot context").fill("Send your OTP immediately.");
  const screenshot = await analyze(page, testInfo, "screenshot-context");
  expect(screenshot.imageAnalysis.status).toBe("unavailable");
  expect(screenshot.assessment.input.context).toBe("Send your OTP immediately.");
  await expect(page.getByRole("heading", { name: "Prevention and recovery" })).toBeVisible();
  await page.getByRole("button", { name: "Clear / new scan" }).click();
  await expect(page.getByLabel("Message or suspicious text")).toHaveValue("");
  await expect(page.getByLabel(/Use Gemini for context/)).not.toBeChecked();
  await page.getByText("Try a synthetic example", { exact: true }).click();
  for (const [label, value] of [
    ["Banking / KYC phishing", "Urgent:"],
    ["Employment advance fee", "Congratulations!"],
    ["Digital arrest impersonation", "This is the police."],
    ["Suspicious website", "https://sbi.login.secure.verify.example.com/kyc"],
    ["Legitimate communication", "The college library"],
  ]) {
    await page.getByRole("button", { name: label!, exact: true }).click();
    const input = label === "Suspicious website" ? page.locator("#scan-url") : page.locator("#scan-content");
    expect(await input.inputValue()).toContain(value);
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
    await analyze(page, testInfo, label!.toLowerCase().replaceAll(/[^a-z]+/g, "-"));
  }
  expect(errors).toEqual([]);
});

test("provider review validation is visible and focused, then local-only retry works", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await page.getByLabel(/Use Gemini for context/).check();
  let requests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/scan") requests++; });
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.locator("#input-error")).toContainText("Review the content");
  await expect(page.locator("#input-error")).toBeFocused();
  await expect(page.locator("#input-error")).toBeInViewport();
  expect(requests).toBe(0);
  await page.getByLabel(/Use Gemini for context/).uncheck();
  await analyze(page, testInfo, "consent-recovery");
});
