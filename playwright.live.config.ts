import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./live-e2e",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  outputDir: "test-results/live",
  use: { baseURL: "http://127.0.0.1:3001", trace: "off", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3001",
    url: "http://127.0.0.1:3001",
    reuseExistingServer: false,
    timeout: 60_000,
    env: { SAFE_BROWSING_ENABLED: "true" },
  },
});
