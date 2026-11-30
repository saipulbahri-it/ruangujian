import { defineConfig, devices } from "@playwright/test";
const frontendPort = Number(process.env.LIVE_TEST_FRONTEND_PORT ?? 8788);
if (!Number.isInteger(frontendPort) || frontendPort < 1 || frontendPort > 65535)
  throw new Error("LIVE_TEST_FRONTEND_PORT tidak valid.");
const origin = `http://127.0.0.1:${frontendPort}`;
const apiPort = Number(process.env.LIVE_TEST_API_PORT ?? 8791);
if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535)
  throw new Error("LIVE_TEST_API_PORT tidak valid.");
export default defineConfig({
  outputDir: "test-results/live",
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
      url: `http://127.0.0.1:${apiPort}/api/health`,
      reuseExistingServer: false,
      env: {
        RUANG_UJIAN_ENV: "qa",
        LOCAL_API_PORT: String(apiPort),
        LOCAL_APP_ORIGIN: origin,
      },
    },
    {
      command: `npx wrangler pages dev out --ip 127.0.0.1 --port ${frontendPort} --inspector-port 9242 --persist-to .wrangler/state-live-test --binding SUPABASE_API_URL=http://127.0.0.1:${apiPort}`,
      url: origin,
      reuseExistingServer: false,
    },
  ],
});
