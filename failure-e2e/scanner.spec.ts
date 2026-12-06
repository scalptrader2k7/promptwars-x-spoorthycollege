import { expect, test } from "@playwright/test";

test("actual missing-provider runtime remains usable and shows its limitations", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await page.getByLabel(/Use Gemini for context/).check();
  await page.getByLabel(/I reviewed the content/).check();
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const http = await response;
  expect(http.status()).toBe(200);
  const body = await http.json();
  expect(body.assessment.providers.find((p: { provider: string }) => p.provider === "gemini").availability).toBe("not_configured");
  await expect(page.getByText("Gemini credentials are unconfigured.", { exact: true })).toBeVisible();
  await expect(page.getByText("55 / 100", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("actual-provider-unavailable.png"), fullPage: true });
  await page.getByRole("button", { name: "Clear / new scan" }).click();
  await page.getByLabel("Message or suspicious text").fill("The college library closes Friday.");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByText("No score available", { exact: true })).toBeVisible();
});

test("disabled Safe Browsing runtime skips Google lookup even with key configured and consent checked", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Website URL", exact: true }).click();
  await page.getByRole("textbox", { name: "Website URL", exact: true }).fill("https://testsafebrowsing.appspot.com/s/malware.html");
  await page.getByLabel(/Check URL reputation/).check();
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const http = await response;
  expect(http.status()).toBe(200);
  const body = await http.json();
  expect(body.reputation[0]?.status).toBe("not_assessed");
  expect(body.assessment.providers.find((p: { provider: string }) => p.provider === "safe_browsing")).toMatchObject({
    availability: "disabled",
    status: "not_assessed",
  });
  await expect(page.getByText(/Safe Browsing is disabled by server configuration/).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Warning: this destination may be risky" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("actual-safe-browsing-disabled.png"), fullPage: true });
});

test("real offline request fails visibly, then reconnecting permits a real retry", async ({ page, context }, testInfo) => {
  await page.goto("/");
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.locator("#input-error")).toHaveText(/Network connection failed/);
  await expect(page.locator("#input-error")).toBeFocused();
  await expect(page.locator("#input-error")).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("actual-offline-error.png"), fullPage: true });
  await context.setOffline(false);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByText("55 / 100", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("actual-network-recovery.png"), fullPage: true });
});
