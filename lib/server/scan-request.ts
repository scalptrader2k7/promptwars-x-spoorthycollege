import "server-only";
import { MAX_SCREENSHOT_BYTES } from "../scam/contracts";
import { scanRequestSchema, type ScanRequest } from "../scam/scan-contracts";
import { safeParseUrl } from "../scam/urls";
import { BodyError, readBoundedBody } from "../bounded-body";
import { validateAndSanitizeImage } from "./images";

export const MAX_SCAN_JSON_BYTES = 64 * 1024;
export const MAX_SCAN_MULTIPART_BYTES = MAX_SCREENSHOT_BYTES + 64 * 1024;

export async function parseScanRequest(request: Request): Promise<ScanRequest> {
  const origin = request.headers.get("origin");
  // Next.js normalizes loopback Request URLs to localhost. The HTTP Host is the
  // browser's actual destination authority. Do not trust forwarded-host headers.
  let expectedOrigin = new URL(request.url).origin;
  const host = request.headers.get("host");
  if (host) {
    try {
      if (!/^[a-z0-9.\-:[\]]+$/i.test(host)) throw new Error("invalid_host");
      expectedOrigin = new URL(`${new URL(request.url).protocol}//${host}`).origin;
    } catch { throw new BodyError(403, "Cross-origin scanner requests are not allowed."); }
  }
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") throw new BodyError(403, "Cross-origin scanner requests are not allowed.");
  if (request.headers.has("content-encoding") && request.headers.get("content-encoding") !== "identity") throw new BodyError(415, "Compressed request bodies are unsupported.");
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json" && type !== "multipart/form-data") throw new BodyError(415, "Use application/json or multipart/form-data.");
  try {
    const bytes = await readBoundedBody(request, type === "application/json" ? MAX_SCAN_JSON_BYTES : MAX_SCAN_MULTIPART_BYTES);
    if (type === "application/json") {
      const parsed = scanRequestSchema.parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
      if (parsed.input.mode === "screenshot") throw new BodyError(415, "Screenshots require multipart form data.");
      if (parsed.input.mode === "url" && !safeParseUrl(parsed.input.url)) throw new BodyError(400, "URL input must be an absolute HTTP or HTTPS URL.");
      return parsed;
    }
    // Parse only after the complete multipart request has passed a streaming byte cap.
    const form = await new Response(new Uint8Array(bytes), { headers: { "content-type": request.headers.get("content-type")! } }).formData();
    const seen = new Set<string>();
    for (const [name] of form.entries()) {
      if (!["image", "context", "exposure", "consent"].includes(name) || seen.has(name)) throw new BodyError(400, "Unknown or duplicate multipart field.");
      seen.add(name);
    }
    const image = form.get("image");
    if (!image || typeof image === "string") throw new BodyError(400, "One screenshot file is required.");
    if (image.size > MAX_SCREENSHOT_BYTES) throw new BodyError(413, "Image exceeds 3 MiB.");
    for (const field of ["context", "exposure", "consent"]) if (form.has(field) && typeof form.get(field) !== "string") throw new BodyError(400, "Metadata fields must be text.");
    const context = form.get("context") as string | null;
    const consentRaw = form.get("consent") as string | null;
    if ((context?.length ?? 0) > 8_000 || (consentRaw?.length ?? 0) > 500) throw new BodyError(400, "Multipart metadata exceeds allowed limits.");
    const input = scanRequestSchema.parse({ input: { mode: "screenshot", image: { bytes: new Uint8Array(await image.arrayBuffer()), mimeType: image.type }, context: context ?? "", exposure: form.get("exposure") ?? "received" }, consent: consentRaw ? JSON.parse(consentRaw) : undefined });
    if (input.input.mode !== "screenshot") throw new Error("unreachable");
    input.input.image = await validateAndSanitizeImage(input.input.image.bytes, input.input.image.mimeType);
    return input;
  } catch (error) {
    if (error instanceof BodyError) throw error;
    throw new BodyError(400, "Scan payload failed validation.");
  }
}
