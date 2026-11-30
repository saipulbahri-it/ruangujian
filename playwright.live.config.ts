import { defineConfig, devices } from "@playwright/test";
const origin = "http://127.0.0.1:8788";
export default defineConfig({
  testDir: "./tests/live",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: origin, trace: "retain-on-failure" },
  projects: [
    {
      name: "chrome-live",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: [
    {
      command: "npx tsx scripts/local-api.ts",
      url: "http://127.0.0.1:8791/api/health",
      reuseExistingServer: true,
      env: {
        RUANG_UJIAN_ENV: "qa",
        LOCAL_API_PORT: "8791",
        LOCAL_APP_ORIGIN: origin,
      },
    },
    {
      command:
        "npx wrangler pages dev out --ip 127.0.0.1 --port 8788 --binding SUPABASE_API_URL=http://127.0.0.1:8791",
      url: "http://127.0.0.1:8788",
      reuseExistingServer: true,
    },
  ],
});
