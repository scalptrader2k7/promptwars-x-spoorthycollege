// @vitest-environment node
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../benchmark/frozen-manifest.json";

describe("frozen no-retry benchmark CLI", () => {
  it.each(["Provider deadline exceeded.", "Provider request failed or returned invalid data."])("reserves only one attempt after %s", async detail => {
    const base = path.resolve(".benchmark");
    mkdirSync(base, { recursive: true });
    const fixture = mkdtempSync(path.join(base, "cli-no-retry-"));
    for (const file of ["benchmark/dataset.json", "benchmark/policy.json", "benchmark/frozen-manifest.json", ...Object.keys(manifest.detectorFiles)]) {
      const target = path.join(fixture, file);
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(path.resolve(file), target);
    }
    const bundle = path.join(fixture, "runner.cjs");
    const fakeProvider = `export function createGeminiProvider() { return { analyze: async () => { require('node:fs').appendFileSync('calls.txt', 'call\\n'); throw new Error(${JSON.stringify(detail)}); } }; } export const geminiScamProvider = createGeminiProvider();`;
    await build({
      entryPoints: ["benchmark/cli.ts"], outfile: bundle, bundle: true, platform: "node", format: "cjs", logLevel: "silent",
      banner: { js: "globalThis.fetch = async () => { throw new Error('Network forbidden in CLI regression'); };" },
      plugins: [{ name: "isolated-provider", setup(plugin) {
        plugin.onResolve({ filter: /gemini-provider$/ }, () => ({ path: "provider", namespace: "fixture" }));
        plugin.onResolve({ filter: /^server-only$/ }, () => ({ path: "server-only", namespace: "fixture" }));
        plugin.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: args.path === "provider" ? fakeProvider : "", loader: "js" }));
      } }],
    });
    writeFileSync(path.join(fixture, "fixture-only.txt"), "No external provider or saved measurement is used by this test.");
    execFileSync(process.execPath, [bundle, "--live", "--max-requests", "5"], {
      cwd: fixture, env: { ...process.env, GEMINI_API_KEY: "synthetic-stub-only", GEMINI_MODEL: "synthetic-test-only" },
      timeout: 15_000, stdio: "pipe",
    });
    const result = JSON.parse(readFileSync(path.join(fixture, "benchmark/results/results.json"), "utf8"));
    expect(readFileSync(path.join(fixture, "calls.txt"), "utf8").match(/call/g)).toHaveLength(1);
    expect(result.rows.reduce((sum: number, row: { providerAttempts?: number }) => sum + (row.providerAttempts ?? 0), 0)).toBe(1);
    expect(result.rows.filter((row: { providerStatus: string }) => row.providerStatus === "error")).toHaveLength(1);
    expect(result.rows.filter((row: { providerStatus: string }) => row.providerStatus === "not_requested")).toHaveLength(99);
  }, 20_000); // The real CLI deliberately paces even its first request by 6.667s.
});
