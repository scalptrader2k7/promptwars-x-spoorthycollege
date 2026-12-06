import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { runSchema } from "../lib/benchmark/contracts";
import { calculateMetrics } from "../lib/benchmark/metrics";

test("published view reflects actual generated results without starting provider requests", async ({ page }) => {
  const run = runSchema.parse(JSON.parse(readFileSync("benchmark/results/public.json", "utf8")));
  const requests: string[] = [];
  page.on("request", r => { if (r.method() === "POST" || !r.url().startsWith("http://127.0.0.1:3006")) requests.push(r.url()); });
  await page.goto("/benchmark");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: "Measured detection performance" })).toBeVisible();
  await expect(page.getByText(/100 project-authored synthetic cases: 50 scam, 40 legitimate, 10 ambiguous/)).toBeVisible();
  await expect(page.getByText(`Dataset SHA-256: ${run.datasetSha256}`)).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(4);
  const rules = calculateMetrics(run.rows, "rules");
  const matrix = page.getByRole("region", { name: "Rules only matrix", exact: true });
  await expect(matrix.getByRole("row").nth(1).getByRole("cell").first()).toHaveText(String(rules.tp));
  await expect(page.getByRole("button")).toHaveCount(0);
  // A collapsed native disclosure has empty innerText; verify the published
  // operational values after opening it, rather than treating them as missing.
  const summary = page.getByText("Full-dataset operational metrics (includes incomplete evaluations)", { exact: true });
  await summary.focus();
  await page.keyboard.press("Enter");
  const operational = summary.locator("..").getByRole("listitem");
  await expect(operational).toHaveCount(3);
  for (const [index, mode] of (["rules", "gemini", "hybrid"] as const).entries()) {
    const metric = calculateMetrics(run.rows, mode);
    await expect(operational.nth(index)).toBeVisible();
    await expect(operational.nth(index)).toContainText(`accuracy ${(metric.accuracy! * 100).toFixed(1)}%`);
    await expect(operational.nth(index)).toContainText(`coverage ${(metric.coverage! * 100).toFixed(1)}%`);
  }
  await page.keyboard.press("Enter");
  await expect(summary.locator("..")).not.toHaveAttribute("open");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  mkdirSync("artifacts/phase74", { recursive: true });
  await page.screenshot({ path: "artifacts/phase74/benchmark-desktop.png", fullPage: true });
  expect(requests).toEqual([]);
});

test("mobile tables remain readable by keyboard and scanner remains reachable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/benchmark");
  await page.waitForLoadState("networkidle");
  const region = page.getByRole("region", { name: "Detection performance comparison" });
  await region.focus();
  await expect(region).toBeFocused();
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await region.evaluate(element => { element.scrollLeft = 0; });
  await page.screenshot({ path: "artifacts/phase74/benchmark-mobile.png", fullPage: true });
  await page.getByRole("link", { name: "Back to scanner" }).click();
  await expect(page.getByRole("heading", { name: "Unified scam scanner" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View measured detection benchmark" })).toBeVisible();
});
