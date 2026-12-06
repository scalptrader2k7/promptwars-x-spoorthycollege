import nextEnv from "@next/env";
import { spawnSync } from "node:child_process";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
if (process.env.RUN_LIVE_E2E !== "true") throw new Error("Set RUN_LIVE_E2E=true to authorize synthetic live browser checks.");
if (!process.env.GEMINI_API_KEY || !process.env.SAFE_BROWSING_API_KEY) throw new Error("Both server provider keys are required; values omitted.");
const config = process.argv.includes("--development") ? "playwright.live-development.config.ts" : "playwright.live.config.ts";
const result = spawnSync(process.execPath, [path.resolve("node_modules/@playwright/test/cli.js"), "test", "--config", config], { stdio: "inherit", env: process.env });
process.exitCode = result.status ?? 1;
