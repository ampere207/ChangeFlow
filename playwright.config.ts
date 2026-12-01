import { defineConfig, devices } from "@playwright/test";

/**
 * E2E + accessibility tests on a freshly seeded CampusConnect project (e2e/global-setup.ts).
 * By default they run against a production build on port 3100 (fast and stable); set
 * E2E_BASE_URL=http://localhost:3000 to reuse a running dev server instead.
 */
const PORT = 3100;
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}/login`,
        reuseExistingServer: true,
        timeout: 300_000,
        env: { AUTH_TRUST_HOST: "true", DEMO_MODE: "true" },
      },
});
