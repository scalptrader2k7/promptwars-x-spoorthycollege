export class BodyError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

/** Count actual bytes while streaming, including when Content-Length is missing or false. */
export async function readBoundedBody(request: Request | Response, maxBytes: number, timeoutMs = 5_000): Promise<Uint8Array> {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw new BodyError(413, "Request body exceeds the allowed limit.");
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new BodyError(408, "Request body deadline exceeded.")), timeoutMs); });
  try {
    while (true) {
      const part = await Promise.race([reader.read(), deadline]);
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maxBytes) throw new BodyError(413, "Request body exceeds the allowed limit.");
      chunks.push(part.value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally { clearTimeout(timer); reader.releaseLock(); }
}
