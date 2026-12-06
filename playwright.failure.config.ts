import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./failure-e2e",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/failures",
  use: { baseURL: "http://127.0.0.1:3003", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3003",
    url: "http://127.0.0.1:3003",
    reuseExistingServer: false,
    timeout: 60_000,
    env: { GEMINI_API_KEY: "", SAFE_BROWSING_ENABLED: "false" },
  },
});
