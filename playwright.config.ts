import { defineConfig, devices } from '@playwright/test';

// Mockups for now; the Nuxt end-to-end suite joins this config in the foundation plan.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  // Headed locally so the owner sees the browsers; headless in CI (no display).
  use: { headless: !!process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-ios', use: { ...devices['iPhone 14'] } },
    { name: 'mobile-android', use: { ...devices['Pixel 7'] } },
  ],
});
