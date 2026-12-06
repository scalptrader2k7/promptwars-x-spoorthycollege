import { normalizedInputSchema, scanInputSchema, type NormalizedInput } from "./contracts";
import { extractUrls } from "./urls";

/** Metadata is untrusted: check magic bytes too. Full decode/pixel limits belong at the future upload boundary. */
export function hasImageSignature(bytes: Uint8Array, mime: string): boolean {
  const starts = (values: number[]) => values.every((v, i) => bytes[i] === v);
  if (mime === "image/png") return starts([137, 80, 78, 71, 13, 10, 26, 10]);
  if (mime === "image/jpeg") return starts([255, 216, 255]);
  return mime === "image/webp" && starts([82, 73, 70, 70]) && [87, 69, 66, 80].every((v, i) => bytes[i + 8] === v);
}

export function normalizeInput(raw: unknown): NormalizedInput {
  const input = scanInputSchema.parse(raw);
  if (input.mode === "screenshot" && !hasImageSignature(input.image.bytes, input.image.mimeType)) throw new Error("Image signature does not match MIME type");
  const normalized: NormalizedInput = {
    mode: input.mode, exposure: input.exposure,
    content: "content" in input ? input.content : "",
    sender: input.mode === "email" ? input.sender ?? "" : "",
    context: input.mode === "screenshot" ? input.context ?? "" : "",
    url: input.mode === "url" ? input.url : "",
    urls: [], limitations: [],
  };
  // Preserve original text, including whitespace, for exact source offsets.
  normalized.urls = extractUrls(input.mode === "url" ? normalized.url : input.mode === "screenshot" ? normalized.context : normalized.content,
    input.mode === "url" ? "url" : input.mode === "screenshot" ? "context" : "content");
  if (input.mode === "url" && normalized.urls.length === 0) normalized.limitations.push("URL was not parseable as an absolute HTTP/HTTPS URL; no destination was assessed.");
  if (input.mode === "screenshot") normalized.limitations.push("Image signature and size checked only. Image decoding, OCR and visual analysis are not implemented; only supplied context is assessed.");
  if (normalized.urls.length === 50) normalized.limitations.push("URL extraction is capped at 50 unique destinations; additional URLs may not be assessed.");
  return normalizedInputSchema.parse(normalized);
}
