import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: {
    timeout: 10_000
  },
  webServer: {
    command: "npm run dev -- --port 4184 --strictPort",
    url: "http://127.0.0.1:4184",
    reuseExistingServer: false
  },
  use: {
    baseURL: "http://127.0.0.1:4184",
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
