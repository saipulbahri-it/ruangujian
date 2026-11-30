import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  outputDir: "test-results/demo",
  testDir: "./tests",
  testIgnore: ["**/live/**", "**/teacher/**", "**/modules/**", "**/pwa/**", "**/access-cards/**"],
  fullyParallel: true,
  workers: 2,
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  webServer: {
    env: { NEXT_PUBLIC_APP_MODE: "demo", RUANG_UJIAN_ENV: "qa" },
    command: "npm run dev -- --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "chrome",
      use: { ...devices["Desktop Chrome"], channel: "chrome" },
    },
  ],
});
