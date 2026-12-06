import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/production",
  use: { baseURL: "http://127.0.0.1:3002", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run start -- --hostname 0.0.0.0 --port 3002",
    url: "http://127.0.0.1:3002",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
