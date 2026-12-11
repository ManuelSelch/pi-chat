import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./testing/e2e",
  timeout: 15000,
  fullyParallel: false,
  workers: 2,
  use: {
    browserName: "chromium",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
