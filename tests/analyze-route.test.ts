import { describe, expect, it } from "vitest";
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
        model: "gemini-2.5-flash",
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
});
