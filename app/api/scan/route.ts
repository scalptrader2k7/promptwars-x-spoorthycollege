import { NextResponse } from "next/server";
import { BodyError } from "@/lib/bounded-body";
import { parseScanRequest } from "@/lib/server/scan-request";
import { runScan } from "@/lib/server/scan";
import { acquireScanSlot } from "@/lib/server/scan-limiter";
import { PRIVACY_DISCLOSURE, scanResponseSchema } from "@/lib/scam/scan-contracts";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Non-paid preflight: clients must display this disclosure before requesting opt-in. */
export async function GET() { return NextResponse.json({ disclosure: PRIVACY_DISCLOSURE }, { headers }); }

export async function handleScanRequest(request: Request, scan = runScan, acquire = acquireScanSlot) {
  const release = acquire();
  if (!release) return NextResponse.json({ error: "Scanner capacity reached. Try again later." }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
  try {
    const input = await parseScanRequest(request);
    return NextResponse.json(scanResponseSchema.parse(await scan(input)), { headers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof BodyError ? error.message : "Scan could not be completed." }, { status: error instanceof BodyError ? error.status : 500, headers });
  } finally { release(); }
}
export async function POST(request: Request) { return handleScanRequest(request); }
