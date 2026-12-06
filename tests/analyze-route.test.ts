import { describe, expect, it, vi } from "vitest";
import { handleAnalyzeRequest } from "../app/api/analyze/route";
import { ANALYSIS_DISCLAIMER } from "../lib/analysis-schema";

describe("POST /api/analyze route handler", () => {
  it("passes validated requests to the analyzer and returns JSON", async () => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputText: "Test prompt input", context: "unit test" }),
    });

    const response = await handleAnalyzeRequest(req, async (input) => ({
      result: {
        title: "Mock Output",
        summary: `Processed: ${input.inputText}`,
        keyPoints: ["Point 1"],
        actionItems: ["Verify output"],
        confidence: "high",
        disclaimer: ANALYSIS_DISCLAIMER,
      },
      processing: {
        mode: "gemini",
        model: "gemini-3.8-flash",
        notice: "Generated in test.",
      },
    }));

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.result.title).toBe("Mock Output");
  });

  it("rejects empty inputText with 400", async () => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputText: "   " }),
    });

    const response = await handleAnalyzeRequest(req);
    expect(response.status).toBe(400);
  });
  it.each(["exception", "invalid_output"])("returns sanitized no-store JSON for %s", async failure => {
    const req = new Request("http://localhost/api/analyze", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputText: "Synthetic local input" }),
    });
    const response = await handleAnalyzeRequest(req, async () => {
      if (failure === "exception") throw new Error("PRIVATE_INTERNAL_DETAIL");
      return { processing: { notice: "PRIVATE_INTERNAL_DETAIL" } } as never;
    });
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "Local analysis could not be completed. Try again." });
  });
  it("keeps the legacy demo local even when a Gemini key is configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-legacy-fixture");
    try {
      const response = await handleAnalyzeRequest(new Request("http://localhost/api/analyze", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inputText: "Synthetic non-sensitive demo" }),
      }));
      const body = await response.json();
      expect(body.processing.mode).toBe("deterministic_fallback");
      expect(body.processing.fallbackReason).toBe("demo_mode");
      expect(body.processing.notice).toContain("consent");
      expect(JSON.stringify(body)).not.toContain("synthetic-legacy-fixture");
    } finally { vi.unstubAllEnvs(); }
  });
});
