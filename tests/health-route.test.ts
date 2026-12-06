import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../app/api/health/route";

afterEach(() => vi.unstubAllEnvs());

it("reports missing generic provider configuration without claiming scam checks ran", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const response = await GET();
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.services).toEqual({ geminiConfigured: false, scamGeminiCheck: "not_assessed", safeBrowsingCheck: "not_assessed" });
});

it("keeps configuration distinct from assessment and does not disclose the key", async () => {
  vi.stubEnv("GEMINI_API_KEY", "synthetic-health-fixture");
  const body = await (await GET()).json();
  expect(body.services.geminiConfigured).toBe(true);
  expect(body.services.scamGeminiCheck).toBe("not_assessed");
  expect(JSON.stringify(body)).not.toContain("synthetic-health-fixture");
});

it("reports provider configuration separately from live connectivity without making health calls", async () => {
  vi.stubEnv("GEMINI_API_KEY", ""); vi.stubEnv("SAFE_BROWSING_API_KEY", "synthetic-reputation-fixture"); vi.stubEnv("SAFE_BROWSING_ENABLED", "false");
  const body = await (await GET()).json();
  expect(body.providers.gemini.configuration).toBe("unconfigured");
  expect(body.providers.safeBrowsing.configuration).toBe("configured");
  expect(body.providers.safeBrowsing.enabled).toBe(false);
  expect(body.providers.safeBrowsing.connectivity).toBe("not_verified");
  expect(body.providers.safeBrowsing.lastVerifiedAt).toBeNull();
  expect(JSON.stringify(body)).not.toContain("synthetic-reputation-fixture");
});
