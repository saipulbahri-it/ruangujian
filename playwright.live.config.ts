import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/live",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://127.0.0.1:8788", trace: "retain-on-failure" },
  projects: [
    {
      name: "chrome-live",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
  webServer: [
    {
      command: "npx tsx scripts/local-api.ts",
      url: "http://127.0.0.1:8790/api/health",
      reuseExistingServer: true,
    },
    {
      command:
        "npx wrangler pages dev out --ip 127.0.0.1 --port 8788 --binding SUPABASE_API_URL=http://127.0.0.1:8790",
      url: "http://127.0.0.1:8788",
      reuseExistingServer: true,
    },
  ],
});
