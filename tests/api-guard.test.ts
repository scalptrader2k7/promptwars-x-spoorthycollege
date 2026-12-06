import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseJsonRequest } from "../lib/api-guard";

const testSchema = z.object({ message: z.string().trim().min(1).max(100) }).strict();

describe("parseJsonRequest security guard", () => {
  it("rejects non-JSON requests with 415", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hello",
    });
    const result = await parseJsonRequest(req, testSchema);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(415);
  });

  it("rejects oversized requests with 413 without echoing payload", async () => {
    const secret = "SENSITIVE_INPUT_MUST_NOT_BE_ECHOED";
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: `${secret} ${"x".repeat(500)}` }),
    });
    const result = await parseJsonRequest(req, testSchema, 100);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(413);
      expect(await result.response.text()).not.toContain(secret);
    }
  });

  it("rejects malformed JSON and invalid schemas with 400", async () => {
    const badJson = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad",
    });
    const r1 = await parseJsonRequest(badJson, testSchema);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.response.status).toBe(400);

    const extraField = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "ok", unexpected: true }),
    });
    const r2 = await parseJsonRequest(extraField, testSchema);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.response.status).toBe(400);
  });
});
