import { defineConfig, devices } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:8081';

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // Boot the static SPA server (serves the test-bridge-enabled web bundle
  // on port 8081). The Express API on port 5000 must already be running
  // (Replit `Start application` workflow). If you're running this outside
  // Replit, start it manually with `npm run dev`.
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'tsx script/serve-test-spa.ts',
        url: 'http://localhost:8081/',
        reuseExistingServer: true,
        timeout: 30_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 400, height: 720 },
  },
  projects: [
    {
      name: 'mobile-web',
      use: {
        browserName: 'chromium',
        viewport: { width: 400, height: 720 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
      },
    },
  ],
});

// `devices` import kept for future use; suppress unused-import lint.
void devices;
