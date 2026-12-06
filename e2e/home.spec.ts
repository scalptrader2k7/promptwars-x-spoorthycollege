import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Hackathon starter smoke and accessibility flow", () => {
  test("loads demo input, runs analysis, and passes axe accessibility checks", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: /structured ai & google services workspace/i }),
    ).toBeVisible();

    const initialScan = await new AxeBuilder({ page }).analyze();
    expect(initialScan.violations).toEqual([]);

    await page.getByRole("button", { name: /load demo input/i }).click();
    await page.getByRole("button", { name: /run structured analysis/i }).click();

    await expect(
      page.getByRole("heading", { name: /structured analysis/i }),
    ).toBeVisible();

    const postSubmitScan = await new AxeBuilder({ page }).analyze();
    expect(postSubmitScan.violations).toEqual([]);
  });
});
