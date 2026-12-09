import { defineConfig, devices } from "@playwright/test";

const live = process.env.BASE_URL;
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  expect: { timeout: 15000 },
  workers: 2,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: live ?? "http://127.0.0.1:4174",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  ...(live
    ? {}
    : {
        webServer: {
          command:
            "npm run preview -- --host 127.0.0.1 --port 4174 --strictPort",
          url: "http://127.0.0.1:4174",
          reuseExistingServer: !process.env.CI,
        },
      }),
});
