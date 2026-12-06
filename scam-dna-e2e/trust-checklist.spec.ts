import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const ARTIFACT_DIR = path.resolve("artifacts/phase72");

test("Interactive trust verification checklist works, preserves risk score, and resets on new scan", async ({ page }) => {
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  const input = page.getByLabel("Message or suspicious text");
  await input.fill("Urgent: your bank account will be blocked. Send your OTP immediately.");
  let reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  expect((await reply).status()).toBe(200);

  const checklistSection = page.getByRole("region", { name: "Trust verification checklist" });
  await expect(checklistSection).toBeVisible();
  await expect(page.getByText("70 / 100", { exact: true })).toBeVisible();

  const boxes = checklistSection.getByRole("checkbox");
  const count = await boxes.count();
  expect(count).toBeGreaterThan(0);
  await expect(checklistSection.getByText(`0 of ${count} verification checks completed`)).toBeVisible();

  for (let i = 0; i < count; i++) {
    await boxes.nth(i).check();
  }
  await expect(checklistSection.getByText(`${count} of ${count} verification checks completed`)).toBeVisible();
  // Risk score must never be reduced by completing checklist items.
  await expect(page.getByText("70 / 100", { exact: true })).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "trust-checklist-completed.png"), fullPage: true });

  // Submitting a new scan with the exact UAT internship offer must reset checklist progress
  // and exclude false scarcity, SEBI/RBI investment advice, and remote-access advice.
  await input.fill(
    "Congratulations! You have been selected for a software development internship with a monthly stipend of Rs. 45,000. Pay a refundable registration fee of Rs. 2,999 today to secure your position. Do not contact the company's official HR department.",
  );
  reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  expect((await reply).status()).toBe(200);

  await expect(page.getByRole("heading", { name: "False scarcity", exact: true })).toHaveCount(0);
  await expect(checklistSection.getByText(/SEBI\/RBI/i)).toHaveCount(0);
  await expect(checklistSection.getByText(/remote-access/i)).toHaveCount(0);
  await expect(page.getByText(/A lack of known reputation matches does not establish safety/)).toBeVisible();

  const nextBoxes = checklistSection.getByRole("checkbox");
  const nextCount = await nextBoxes.count();
  expect(nextCount).toBeGreaterThan(0);
  await expect(checklistSection.getByText(`0 of ${nextCount} verification checks completed`)).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "trust-checklist-reset.png"), fullPage: true });
});
