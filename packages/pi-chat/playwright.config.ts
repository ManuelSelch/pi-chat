import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./testing/e2e",
  timeout: 15000,
  fullyParallel: false,
  workers: 2,
  use: {
    browserName: "chromium",
    headless: true,
    trace: { mode: "retain-on-failure", screenshots: process.env.PI_CHAT_TEST_SCREENSHOTS === "1" },
    screenshot: process.env.PI_CHAT_TEST_SCREENSHOTS === "1" ? "only-on-failure" : "off",
  },
});
