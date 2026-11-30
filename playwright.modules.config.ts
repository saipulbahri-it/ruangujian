import { defineConfig } from "@playwright/test";
export default defineConfig({
  outputDir: "test-results/modules-api",
  testDir: "./tests/modules",
  testIgnore: "browser.spec.ts",
  workers: 1,
  timeout: 60000,
  fullyParallel: false,
});
