import { NextResponse } from "next/server";
import { analyzeRequestSchema, analyzeResponseSchema, type AnalyzeRequest, type AnalyzeResponse } from "@/lib/analysis-schema";
import { parseJsonRequest } from "@/lib/api-guard";
import { runStructuredAnalysis } from "@/lib/gemini";

export const runtime = "nodejs";
export const MAX_ANALYZE_BODY_BYTES = 32_000;

type Analyzer = (input: AnalyzeRequest) => Promise<AnalyzeResponse>;

export async function handleAnalyzeRequest(
  request: Request,
  analyze: Analyzer = async (input) => {
    const result = await runStructuredAnalysis({ ...input, mode: "demo" });
    result.processing.notice = "Local demonstration only. External scam analysis requires explicit scanner privacy consent.";
    return result;
  },
) {
  const guarded = await parseJsonRequest(request, analyzeRequestSchema, MAX_ANALYZE_BODY_BYTES);
  if (!guarded.ok) {
    return guarded.response;
  }

  try {
    const response = analyzeResponseSchema.parse(await analyze(guarded.data));
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Local analysis could not be completed. Try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(request: Request) {
  return handleAnalyzeRequest(request);
}
