import { MAX_SCREENSHOT_BYTES, type ExposureStage, type ScanInput } from "./scam/contracts";
import { DISCLOSURE_VERSION, scanRequestSchema, scanResponseSchema } from "./scam/scan-contracts";
import { safeParseUrl } from "./scam/urls";

export type ScannerDraft = { mode: ScanInput["mode"]; content: string; url: string; sender: string; context: string; file: File | null; exposure: ExposureStage };
export type ProviderConsent = { gemini: boolean; safeBrowsing: boolean; reviewedNonSensitive: boolean };
export const EMPTY_DRAFT: ScannerDraft = { mode: "text", content: "", url: "", sender: "", context: "", file: null, exposure: "received" };
export const NO_CONSENT: ProviderConsent = { gemini: false, safeBrowsing: false, reviewedNonSensitive: false };
export const REQUEST_TIMEOUT_MS = 35_000;

export function fileError(file: File): string | null {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Choose a PNG, JPEG or WebP screenshot.";
  if (!file.size || file.size > MAX_SCREENSHOT_BYTES) return "Choose a non-empty screenshot no larger than 3 MiB.";
  return null;
}

export function buildScanRequest(draft: ScannerDraft, consent: ProviderConsent): RequestInit {
  const permission = { ...consent, disclosureVersion: DISCLOSURE_VERSION };
  if (consent.gemini && !consent.reviewedNonSensitive) throw new Error("Review the content and confirm you removed sensitive or personal information before using Gemini.");
  if (draft.mode === "screenshot") {
    if (!draft.file) throw new Error("Choose a screenshot to analyze.");
    const error = fileError(draft.file);
    if (error) throw new Error(error);
    if (draft.context.length > 8_000) throw new Error("Context must be at most 8,000 characters.");
    const form = new FormData();
    form.set("image", draft.file);
    form.set("context", draft.context);
    form.set("exposure", draft.exposure);
    form.set("consent", JSON.stringify(permission));
    return { method: "POST", body: form, cache: "no-store" };
  }
  if (draft.mode === "url" && !safeParseUrl(draft.url.trim())) throw new Error("Enter an absolute HTTP or HTTPS URL, up to 2,048 characters, without spaces or backslashes.");
  const input = draft.mode === "url" ? { mode: draft.mode, url: draft.url, exposure: draft.exposure }
    : { mode: draft.mode, content: draft.content, exposure: draft.exposure, ...(draft.mode === "email" && draft.sender.trim() ? { sender: draft.sender } : {}) };
  const parsed = scanRequestSchema.safeParse({ input, consent: permission });
  if (!parsed.success) throw new Error("Enter between 1 and 8,000 characters of content. An optional sender must be at most 320 characters.");
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data), cache: "no-store" };
}

/** Bound streamed response size as well as request time. Never show arbitrary server error text. */
export async function requestScan(init: RequestInit, signal: AbortSignal) {
  const response = await fetch("/api/scan", { ...init, signal });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) throw new Error("Scanner capacity reached. Wait 60 seconds and try again.");
    if ([400, 413, 415].includes(response.status)) throw new Error("The server rejected this input. Check its format and limits; screenshots must be static, valid images up to 4096 pixels per side and 12 million pixels.");
    throw new Error("The scan could not be completed. Try again.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    await response.body?.cancel();
    throw new Error("The scanner returned an unexpected response. Try again.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The scanner returned an empty response. Try again.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 1024 * 1024) { await reader.cancel(); throw new Error("The scanner response exceeded its size limit. Try again."); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  let payload: unknown;
  try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("The scanner returned an invalid response. Try again."); }
  const result = scanResponseSchema.safeParse(payload);
  if (!result.success || result.data.reputation.some(r => [r.checkedAt, r.validUntil].some(time => time !== null && time > 8.64e15))) throw new Error("The scanner returned an invalid response. Try again.");
  return result.data;
}
