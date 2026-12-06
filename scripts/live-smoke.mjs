import nextEnv from "@next/env";
import { spawnSync } from "node:child_process";
import path from "node:path";

// Load existing server configuration without printing contents. Keys stay in process env.
nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const result = spawnSync(process.execPath, [path.resolve("node_modules/vitest/vitest.mjs"), "run", "--config", "vitest.live.config.ts", ...process.argv.slice(2)], { stdio: "inherit", env: process.env });
process.exitCode = result.status ?? 1;
