import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./benchmark-e2e", workers: 1, retries: 0, reporter: "list",
  outputDir: "test-results/benchmark",
  use: { baseURL: "http://127.0.0.1:3006", ...devices["Desktop Chrome"] },
  webServer: { command: "npm run start -- --hostname 127.0.0.1 --port 3006", url: "http://127.0.0.1:3006", reuseExistingServer: false, timeout: 60000 },
});
