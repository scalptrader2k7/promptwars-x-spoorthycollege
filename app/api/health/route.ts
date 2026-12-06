import { NextResponse } from "next/server";
import { providerReadiness } from "@/lib/server/readiness";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    services: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      scamGeminiCheck: "not_assessed",
      safeBrowsingCheck: "not_assessed",
    },
    providers: { gemini: providerReadiness("gemini"), safeBrowsing: providerReadiness("safe_browsing") },
    timestamp: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}
