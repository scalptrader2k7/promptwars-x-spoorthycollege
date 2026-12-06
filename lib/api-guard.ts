import { NextResponse } from "next/server";
import type { ZodType } from "zod";

export const DEFAULT_MAX_BODY_BYTES = 32_000;

export type GuardResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse<{ error: string }> };

/**
 * Validates incoming JSON requests against content-type, byte size, JSON syntax,
 * and a strict Zod schema without echoing untrusted payload content in errors.
 */
export async function parseJsonRequest<T>(
  request: Request,
  schema: ZodType<T>,
  maxBytes = DEFAULT_MAX_BODY_BYTES,
): Promise<GuardResult<T>> {
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request must have Content-Type: application/json." },
        { status: 415 },
      ),
    };
  }

  const headerLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(headerLength) && headerLength > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request body exceeds the maximum allowed size." },
        { status: 413 },
      ),
    };
  }

  let parsedBody: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body exceeds the maximum allowed size." },
          { status: 413 },
        ),
      };
    }
    parsedBody = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request body must contain valid JSON." },
        { status: 400 },
      ),
    };
  }

  const result = schema.safeParse(parsedBody);
  if (!result.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request payload failed schema validation." },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: result.data };
}
