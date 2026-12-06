// @vitest-environment node
import { networkInterfaces } from "node:os";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { localDevOrigins } from "../lib/dev-origins";

const require = createRequire(import.meta.url);
const { blockCrossSiteDEV } = require("next/dist/server/lib/router-utils/block-cross-site-dev") as {
  blockCrossSiteDEV: (req: unknown, res: unknown, origins: string[], hostname: string) => boolean;
};

describe("Next.js development-origin regression", () => {
  it("admits this machine's alternate origins to the actual Next HMR gate and rejects unrelated origins", () => {
    const origins = localDevOrigins(networkInterfaces());
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const host of ["localhost", ...origins]) {
        const response = { statusCode: 200, end: vi.fn() };
        expect(blockCrossSiteDEV({ url: "/_next/hmr", headers: { origin: `http://${host}:3000` } }, response, origins, "0.0.0.0")).toBe(false);
        expect(response.end).not.toHaveBeenCalled();
      }
      for (const origin of ["https://untrusted.example", "http://192.0.2.254:3000", "null"]) {
        const response = { statusCode: 200, end: vi.fn() };
        expect(blockCrossSiteDEV({ url: "/_next/hmr", headers: { origin } }, response, origins, "0.0.0.0")).toBe(true);
        expect(response.statusCode).toBe(403);
      }
      expect(origins.some(host => host.includes("*"))).toBe(false);
    } finally { warning.mockRestore(); }
  });
});
