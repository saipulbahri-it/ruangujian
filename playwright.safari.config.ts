import { defineConfig, devices } from "@playwright/test";

// Only loopback synthetic API routes; no production or database binding.
export default defineConfig({
  testDir: "./tests/browser-compat",
  testMatch: "student-browser-compat.spec.ts",
  outputDir: "test-results/safari",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3181",
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "iphone-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
    { name: "desktop-webkit", use: { ...devices["Desktop Safari"], browserName: "webkit" } },
  ],
  webServer: {
    command: "node tests/browser-compat/preview.mjs",
    url: "http://127.0.0.1:3181/offline",
    reuseExistingServer: false,
  },
});
