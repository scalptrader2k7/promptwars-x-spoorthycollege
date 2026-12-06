import nextEnv from "@next/env";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

// CLI-only dependencies are declared explicitly; no runtime endpoint is added.
nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
await mkdir(".benchmark", { recursive: true });
await build({ entryPoints: ["benchmark/cli.ts"], outfile: ".benchmark/runner.cjs", bundle: true, platform: "node", format: "cjs", packages: "external", logLevel: "silent", plugins: [{ name: "cli-server-boundary", setup(b) { b.onResolve({ filter: /^server-only$/ }, () => ({ path: "server-only", namespace: "cli" })); b.onLoad({ filter: /.*/, namespace: "cli" }, () => ({ contents: "", loader: "js" })); } }] });
const result = spawnSync(process.execPath, [path.resolve(".benchmark/runner.cjs"), ...process.argv.slice(2)], { stdio: "inherit", env: process.env });
process.exitCode = result.status ?? 1;
