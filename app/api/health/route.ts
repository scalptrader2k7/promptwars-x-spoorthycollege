import { NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { isFirebaseClientConfigured } from "@/lib/firebase-client";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    services: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      firebaseClientConfigured: isFirebaseClientConfigured(),
      firebaseAdminConfigured: isFirebaseAdminConfigured(),
    },
    timestamp: new Date().toISOString(),
  });
}
