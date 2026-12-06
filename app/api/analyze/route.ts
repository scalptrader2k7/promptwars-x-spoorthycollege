import { NextResponse } from "next/server";
import { analyzeRequestSchema, type AnalyzeRequest, type AnalyzeResponse } from "@/lib/analysis-schema";
import { parseJsonRequest } from "@/lib/api-guard";
import { runStructuredAnalysis } from "@/lib/gemini";

export const runtime = "nodejs";
export const MAX_ANALYZE_BODY_BYTES = 32_000;

type Analyzer = (input: AnalyzeRequest) => Promise<AnalyzeResponse>;

export async function handleAnalyzeRequest(
  request: Request,
  analyze: Analyzer = (input) => runStructuredAnalysis(input),
) {
  const guarded = await parseJsonRequest(request, analyzeRequestSchema, MAX_ANALYZE_BODY_BYTES);
  if (!guarded.ok) {
    return guarded.response;
  }

  const response = await analyze(guarded.data);
  return NextResponse.json(response);
}

export async function POST(request: Request) {
  return handleAnalyzeRequest(request);
}
