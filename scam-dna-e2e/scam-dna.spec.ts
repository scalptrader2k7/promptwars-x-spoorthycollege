import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const ARTIFACT_DIR = path.resolve("artifacts/phase71");

test("Scam DNA renders accurately across phishing, fake internship, digital arrest, and legitimate scenarios", async ({ page }) => {
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  const scenarios = [
    {
      name: "scam-dna-phishing",
      content: "Urgent: your account will be blocked. Send your OTP immediately.",
      expectedHeadings: ["Urgency and time pressure", "Fear and intimidation", "Credential harvesting"],
      expectEmpty: false,
    },
    {
      name: "scam-dna-fake-internship",
      content: "Guaranteed internship offer: pay a registration fee via https://bit.ly/intern-fee.",
      expectedHeadings: ["Advance-fee manipulation", "Financial temptation"],
      expectEmpty: false,
    },
    {
      name: "scam-dna-digital-arrest",
      content: "This is the CBI police regarding digital arrest; do not tell your family and pay immediately.",
      expectedHeadings: ["Authority impersonation", "Fear and intimidation", "Discouragement of independent verification"],
      expectEmpty: false,
    },
    {
      name: "scam-dna-legitimate-bank",
      content: "Your bank statement for November is available in your official banking app. Never share your OTP or password with anyone.",
      expectedHeadings: [],
      expectEmpty: true,
    },
    {
      name: "scam-dna-legitimate-urgent",
      content: "Urgent: the college library will close at 5 pm today for maintenance. No payment or verification is needed.",
      expectedHeadings: [],
      expectEmpty: true,
    },
  ];

  const input = page.getByLabel("Message or suspicious text");
  for (const scenario of scenarios) {
    await input.fill(scenario.content);
    const reply = page.waitForResponse(r => r.url().endsWith("/api/scan") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    const http = await reply;
    expect(http.status()).toBe(200);

    const dnaHeading = page.getByRole("heading", { name: "Scam DNA", exact: true });
    await expect(dnaHeading).toBeVisible();
    for (const heading of scenario.expectedHeadings) {
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    if (scenario.expectEmpty) {
      await expect(page.getByText(/distinct tactics? detected/)).toHaveCount(0);
    } else {
      await expect(page.getByText(/distinct tactics? detected/)).toBeVisible();
    }

    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `${scenario.name}.png`), fullPage: true });
  }
});
