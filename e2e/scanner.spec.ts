import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("scanner accepts real JSON and multipart requests with external checks off", async ({ request }) => {
  const disclosure = await request.get("/api/scan");
  expect(disclosure.ok()).toBe(true);
  expect((await disclosure.json()).disclosure.version).toBe("2026-12-06");

  const result = await request.post("/api/scan", { data: { input: { mode: "text", content: "Send your OTP immediately." } } });
  expect(result.status()).toBe(200);
  const body = await result.json();
  expect(body.assessment.risk.score).toBe(55);
  expect(body.assessment.providers.every((p: { status: string }) => p.status === "not_assessed")).toBe(true);
  expect(result.headers()["cache-control"]).toBe("no-store");

  const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background: "white" } }).png().toBuffer();
  const screenshot = await request.post("/api/scan", { multipart: { image: { name: "synthetic.png", mimeType: "image/png", buffer: bytes }, context: "Send your OTP." } });
  expect(screenshot.status()).toBe(200);
  const imageBody = await screenshot.json();
  expect(imageBody.imageAnalysis.status).toBe("unavailable");
  expect(imageBody.assessment.risk.score).toBe(45);
  expect(imageBody.assessment.evidence[0].source.field).toBe("context");

  const invalidConsent = await request.post("/api/scan", { data: { input: { mode: "text", content: "Synthetic sample" }, consent: { gemini: true } } });
  expect(invalidConsent.status()).toBe(400);
});
