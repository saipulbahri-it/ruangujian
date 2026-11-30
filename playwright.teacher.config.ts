import { defineConfig, devices } from "@playwright/test";

const production = process.env.TEACHER_TEST_PRODUCTION === "1";
const origin = production ? "http://127.0.0.1:3180" : "http://127.0.0.1:3002";

export default defineConfig({
  outputDir: "test-results/teacher",
  testDir: "./tests/teacher",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: origin,
    serviceWorkers: "block",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    channel: "chrome",
  },
  webServer: {
    command: production
      ? "node tests/pwa/preview.mjs"
      : "npm run dev -- --port 3002",
    url: production ? `${origin}/offline` : origin,
    env: { NEXT_PUBLIC_APP_MODE: "live" },
    reuseExistingServer: !production && !process.env.CI,
  },
});
