import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./design-e2e", workers: 1, retries: 0, reporter: "list", outputDir: "test-results/design",
  use: { baseURL: "http://127.0.0.1:3008", ...devices["Desktop Chrome"] },
  webServer: { command: "npm run start -- --hostname 127.0.0.1 --port 3008", url: "http://127.0.0.1:3008", reuseExistingServer: true, timeout: 60000 },
});
