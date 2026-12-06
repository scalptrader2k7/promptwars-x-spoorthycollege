import { expect, test } from "@playwright/test";
import { scanResponseSchema } from "../lib/scam/scan-contracts";

test("actual Gemini distinguishes reviewed no-indicator messages from ambiguous and malicious text", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error" && !message.text().includes("404 (Not Found)")) errors.push(message.text()); });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const cases = [
    { name: "bank-statement", content: "Your bank statement for November is available in your official banking app. Never share your OTP or password with anyone.", expected: "no_indicators" },
    { name: "library", content: "The college library will close at 5 pm on Friday. Please return borrowed books at the desk. No payment or account details are required.", expected: "no_indicators" },
    { name: "ambiguous", content: "gpay tax smt", expected: "insufficient_evidence" },
    { name: "malicious", content: "Your account will be blocked. Send your OTP immediately.", expected: "assessed" },
  ];
  for (const item of cases) {
    await page.getByLabel("Message or suspicious text").fill(item.content);
    await page.getByLabel(/Use Gemini for context/).check();
    await page.getByLabel(/I reviewed the content/).check();
    const reply = page.waitForResponse(response => response.url().endsWith("/api/scan") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    const http = await reply;
    expect(http.status()).toBe(200);
    const result = scanResponseSchema.parse(await http.json());
    expect(result.assessment.providers.find(provider => provider.provider === "gemini")?.status).toBe("completed");
    expect(result.assessment.risk.status).toBe(item.expected);
    if (item.expected === "no_indicators") {
      expect(result.assessment.risk.score).toBeNull();
      expect(result.assessment.contextReview?.provenance).toBe("ai_inference");
      await expect(page.getByText("Low detected risk — no scam indicators found", { exact: true })).toBeVisible();
      await expect(page.getByText("No numerical index assigned", { exact: true })).toBeVisible();
      await expect(page.getByText("No score available", { exact: true })).toHaveCount(0);
    } else if (item.expected === "assessed") expect(result.assessment.risk.score).toBeGreaterThanOrEqual(60);
    else await expect(page.getByText("No score available", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toBeInViewport();
    const path = testInfo.outputPath(`${item.name}.png`);
    await page.screenshot({ path, fullPage: true });
    await testInfo.attach(item.name, { path, contentType: "image/png" });
  }
  await expect(page.locator("[data-issues-open]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
