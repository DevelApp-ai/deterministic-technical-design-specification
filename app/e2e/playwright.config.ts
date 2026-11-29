import { defineConfig, devices } from '@playwright/test';

// Dual-lane E2E for the TDS Authoring Studio (R2/R5, sub-issue #64):
// identical test code runs on Chromium and Firefox, because Tier B
// (Firefox/Safari) is a co-equal target, not an afterthought. The app is
// served statically from the parent directory (the app root): same origin,
// no network, matching the deployed Pages posture.
export default defineConfig({
  testDir: './tests',
  outputDir: '../artifacts/test-results',
  timeout: 30000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8123',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } }
  ],
  webServer: {
    command: 'python3 -m http.server 8123 --directory ..',
    url: 'http://127.0.0.1:8123',
    reuseExistingServer: !process.env.CI,
    timeout: 20000
  }
});
