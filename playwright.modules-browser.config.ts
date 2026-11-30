import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  outputDir: "test-results/modules-browser",
  testDir: "./tests/modules",
  testMatch: "browser.spec.ts",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:3122",
    ...devices["Desktop Chrome"],
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npx tsx scripts/local-api.ts",
      url: "http://127.0.0.1:8793/api/health",
      reuseExistingServer: false,
      env: {
        RUANG_UJIAN_ENV: "qa",
        LOCAL_API_PORT: "8793",
        LOCAL_APP_ORIGIN: "http://127.0.0.1:3122",
      },
    },
    {
      command:
        "npx wrangler pages dev out --ip 127.0.0.1 --port 3122 --inspector-port 9243 --persist-to .wrangler/state-modules-test --binding SUPABASE_API_URL=http://127.0.0.1:8793",
      url: "http://127.0.0.1:3122",
      reuseExistingServer: false,
    },
  ],
});
