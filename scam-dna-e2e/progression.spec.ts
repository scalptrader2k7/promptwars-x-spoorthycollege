import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SCENARIO } from "../tests/fixtures/progression";

test("exact conversation shows original order, grounded danger, accessible evidence and unchanged score", async ({ page }) => {
  mkdirSync("artifacts/phase73", { recursive: true });
  const external: string[] = [];
  page.on("request", r => { if (!r.url().startsWith("http://127.0.0.1:3004")) external.push(r.url()); });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Message or suspicious text").fill(SCENARIO);
  const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  const reply = await response;
  expect(reply.status()).toBe(200);
  const body = await reply.json();
  const timeline = page.getByRole("region", { name: "Conversation progression" });
  await expect(timeline).toBeVisible();
  await expect(timeline.getByRole("heading", { level: 3 })).toHaveText([
    "Turn 1: Recruiter", "Turn 2: Student", "Turn 3: Recruiter", "Turn 4: Student", "Turn 5: Recruiter", "Turn 6: Student", "Turn 7: Recruiter",
  ]);
  await expect(timeline.getByText(/Earliest recommended intervention: Turn 5/)).toBeVisible();
  await expect(timeline.getByText("Earliest strong danger checkpoint", { exact: true })).toBeVisible();
  expect(body.assessment.progressionTimeline.turns[0].observations).toEqual([]);
  await expect(page.getByText(`${body.assessment.risk.score} / 100`, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Scam DNA", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trust verification checklist" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await timeline.screenshot({ path: "artifacts/phase73/timeline-desktop.png" });
  // Native keyboard navigation remains usable after results appear.
  const checkbox = page.getByRole("region", { name: "Trust verification checklist" }).getByRole("checkbox").first();
  await checkbox.focus();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();
  expect(external).toEqual([]);
});

test("mobile timeline, legitimate and ambiguous states, and single-message compactness", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  async function scan(content: string) {
    await page.getByLabel("Message or suspicious text").fill(content);
    const response = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    expect((await response).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toBeVisible();
  }
  await scan(SCENARIO);
  const timeline = page.getByRole("region", { name: "Conversation progression" });
  await expect(timeline.getByText("Earliest strong danger checkpoint", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await timeline.screenshot({ path: "artifacts/phase73/timeline-mobile.png" });
  await scan("Recruiter: Interview on Monday.\nStudent: Thanks, I will attend.");
  await expect(timeline.getByText(/Insufficient evidence to identify suspicious progression/)).toBeVisible();
  await expect(timeline.getByRole("list")).toHaveCount(0);
  await timeline.screenshot({ path: "artifacts/phase73/timeline-insufficient.png" });
  await scan("Hello\nHow do I apply?");
  await expect(timeline.getByText(/Timeline unavailable:/)).toBeVisible();
  await scan("Send your OTP immediately.");
  await expect(timeline).toHaveCount(0);
});
