import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./scam-dna-e2e",
  workers: 1,
  retries: 0,
  reporter: "list",
  outputDir: "test-results/scam-dna",
  use: { baseURL: "http://127.0.0.1:3004", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3004",
    url: "http://127.0.0.1:3004",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
