import "server-only";
import sharp from "sharp";
import { MAX_SCREENSHOT_BYTES } from "../scam/contracts";
import { hasImageSignature } from "../scam/input";
import { BodyError } from "../bounded-body";

export const MAX_IMAGE_PIXELS = 12_000_000;
export const MAX_IMAGE_DIMENSION = 4_096;
sharp.cache(false); // Do not retain uploaded image operations/pixels in libvips' process cache.
export async function validateAndSanitizeImage(bytes: Uint8Array, mimeType: string): Promise<{ mimeType: "image/webp"; bytes: Uint8Array<ArrayBuffer> }> {
  if (bytes.length > MAX_SCREENSHOT_BYTES) throw new BodyError(413, "Image exceeds 3 MiB.");
  if (!bytes.length || !["image/png", "image/jpeg", "image/webp"].includes(mimeType) || !hasImageSignature(bytes, mimeType)) throw new BodyError(400, "Invalid or mismatched image type.");
  try {
    const decoder = sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "warning", sequentialRead: true });
    const meta = await decoder.metadata();
    const expected = mimeType.slice(6);
    if (meta.format !== expected || !meta.width || !meta.height || meta.width > MAX_IMAGE_DIMENSION || meta.height > MAX_IMAGE_DIMENSION || meta.width * meta.height > MAX_IMAGE_PIXELS || (meta.pages ?? 1) !== 1) throw new Error("image_limits");
    // Full decode + re-encode rejects damaged pixel data and strips EXIF/XMP/ICC metadata.
    const output = await decoder.rotate().resize({ width: 2_048, height: 2_048, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).timeout({ seconds: 3 }).toBuffer();
    if (output.length > MAX_SCREENSHOT_BYTES) throw new BodyError(413, "Sanitized image exceeds the allowed limit.");
    return { mimeType: "image/webp", bytes: new Uint8Array(output) };
  } catch (error) {
    if (error instanceof BodyError) throw error;
    throw new BodyError(400, "Image could not be decoded within supported limits.");
  }
}
