import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PWA_TEST_PORT ?? 3180);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("PWA_TEST_PORT harus berupa port lokal 1024–65535.");
const origin = `http://127.0.0.1:${port}`;

// Run `npm run build` first. This suite never starts next dev, a database, or a
// production API. The preview copies only static output into an isolated tree.
export default defineConfig({
  testDir: "./tests/pwa",
  testMatch: "**/*.spec.ts",
  outputDir: ".local/auth-pwa-verification/pwa-results",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: origin,
    ...devices["Desktop Chrome"],
    channel: "chrome",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node tests/pwa/preview.mjs",
    url: `${origin}/offline`,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
