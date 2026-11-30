import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  outputDir: "test-results/teacher",
  testDir: "./tests/teacher",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:3002",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    channel: "chrome",
  },
  webServer: {
    command: "npm run dev -- --port 3002",
    url: "http://127.0.0.1:3002",
    env: { NEXT_PUBLIC_APP_MODE: "live" },
    reuseExistingServer: !process.env.CI,
  },
});
