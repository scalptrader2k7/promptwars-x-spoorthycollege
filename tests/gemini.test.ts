import { describe, expect, it } from "vitest";
import { ANALYSIS_DISCLAIMER } from "../lib/analysis-schema";
import { runStructuredAnalysis } from "../lib/gemini";

describe("Gemini structured analysis and fallback", () => {
  it("returns validated Gemini output when provider returns schema-compliant JSON", async () => {
    const response = await runStructuredAnalysis(
      { inputText: "Project requirements summary", context: "Demo", mode: "standard" },
      async () =>
        JSON.stringify({
          title: "Requirements Summary",
          summary: "Input summarizes project requirements.",
          keyPoints: ["Includes core scope"],
          actionItems: ["Confirm milestones"],
          confidence: "high",
          disclaimer: ANALYSIS_DISCLAIMER,
        }),
    );

    expect(response.processing.mode).toBe("gemini");
    expect(response.result.title).toBe("Requirements Summary");
  });

  it("falls back deterministically when provider returns malformed or non-matching JSON", async () => {
    const response = await runStructuredAnalysis(
      { inputText: "Sample input text", context: "", mode: "standard" },
      async () => "not-json",
    );

    expect(response.processing.mode).toBe("deterministic_fallback");
    expect(response.processing.fallbackReason).toBe("invalid_ai_response");
  });

  it("falls back deterministically when provider throws", async () => {
    const response = await runStructuredAnalysis(
      { inputText: "Sample input text", context: "", mode: "standard" },
      async () => {
        throw new Error("network down");
      },
    );

    expect(response.processing.mode).toBe("deterministic_fallback");
    expect(response.processing.fallbackReason).toBe("api_unavailable");
  });

  it("uses deterministic fallback directly in demo mode", async () => {
    const response = await runStructuredAnalysis({
      inputText: "Demo mode test input",
      context: "",
      mode: "demo",
    });

    expect(response.processing.mode).toBe("deterministic_fallback");
    expect(response.processing.fallbackReason).toBe("demo_mode");
  });
});
