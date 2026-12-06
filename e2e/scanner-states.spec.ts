import { expect, test } from "@playwright/test";
import { assessDeterministically } from "../lib/scam/engine";

const mockResponse = () => ({
  assessment: assessDeterministically({ mode: "text", content: "Send your OTP immediately.", exposure: "received" }),
  imageAnalysis: { status: "not_requested", transcription: null, provenance: "ai_inference", limitation: "No image requested." }, reputation: [], imageUrls: [], notices: [],
});

test("mocked partial provider results and error recovery remain distinct from live results", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/scan", async route => {
    if (route.request().method() !== "POST") return route.continue();
    requests++;
    if (requests === 1) return route.fulfill({ status: 503, json: { error: "Synthetic service unavailable" } });
    const body = mockResponse();
    body.assessment.providers = [{ provider: "gemini", availability: "unavailable", status: "provider_unavailable", detail: "Synthetic Gemini outage; local evidence is still available." }, { provider: "safe_browsing", availability: "available", status: "no_known_match", detail: "Synthetic reputation completion." }];
    body.assessment.processing.mode = "hybrid";
    return route.fulfill({ status: 200, json: body });
  });
  await page.goto("/");
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await page.getByLabel(/Use Gemini for context/).check();
  await page.getByLabel(/I reviewed the content/).check();
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.locator("#input-error")).toContainText("could not be completed");
  await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Gemini: provider unavailable" })).toBeVisible();
  await expect(page.getByText("55 / 100", { exact: true })).toBeVisible();
  expect(requests).toBe(2);
});

test("mocked cancellation never displays an old completed response", async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/scan", async route => { await blocked; await route.fulfill({ json: mockResponse() }).catch(() => {}); });
  await page.goto("/");
  await page.getByLabel("Message or suspicious text").fill("Send your OTP immediately.");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByRole("button", { name: "Analyzing…" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel analysis" }).click();
  release();
  await expect(page.getByRole("status")).toContainText("cancelled");
  await expect(page.getByRole("heading", { name: "Risk assessment", exact: true })).toHaveCount(0);
});
