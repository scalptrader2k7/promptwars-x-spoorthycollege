import { networkInterfaces } from "node:os";
import { defineConfig, devices } from "@playwright/test";

const lanAddress = Object.values(networkInterfaces()).flatMap(entries => entries ?? []).find(entry => entry.family === "IPv4" && !entry.internal)?.address;
export default defineConfig({
  testDir: "./live-e2e",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  outputDir: "test-results/live-development",
  projects: [{ name: "live-development" }],
  use: { baseURL: `http://${lanAddress ?? "localhost"}:3000`, trace: "off", ...devices["Desktop Chrome"] },
  // Uses the existing development runtime configuration on port 3000.
});
