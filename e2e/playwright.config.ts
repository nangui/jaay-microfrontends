import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// Secrets for this run only. The runner evaluates this file first, so workers inherit the values.
process.env.E2E_JWT_SECRET ??= randomBytes(32).toString('hex');
process.env.E2E_WEBHOOK_SECRET ??= randomBytes(24).toString('hex');
process.env.E2E_ADMIN_PASSWORD ??= randomBytes(12).toString('hex');
process.env.E2E_DEMO_PASSWORD ??= randomBytes(12).toString('hex');
process.env.E2E_MANAGER_PASSWORD ??= randomBytes(12).toString('hex');

/** Needs the API and the three web apps built first: `pnpm build:web`. */
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'report' }]] : [['list']],
  // Headed locally so the owner sees the browsers; headless in CI (no display).
  use: { baseURL: 'http://localhost:3001', headless: !!process.env.CI, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command: 'node e2e/start-api.mjs',
      cwd: '..',
      url: 'http://localhost:3000/health',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        JWT_SECRET: process.env.E2E_JWT_SECRET,
        POLAR_MODE: 'fake',
        POLAR_WEBHOOK_SECRET: process.env.E2E_WEBHOOK_SECRET,
        WEB_URL: 'http://localhost:3001',
        E2E_ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD,
        E2E_DEMO_PASSWORD: process.env.E2E_DEMO_PASSWORD,
        E2E_MANAGER_PASSWORD: process.env.E2E_MANAGER_PASSWORD,
      },
    },
    { command: 'node serve.mjs', cwd: '../apps/web-modules', url: 'http://localhost:4201/remoteEntry.json', reuseExistingServer: false },
    { command: 'node serve.mjs', cwd: '../apps/web-admin', url: 'http://localhost:4202/remoteEntry.json', reuseExistingServer: false },
    { command: 'node serve.mjs', cwd: '../apps/web-shell', url: 'http://localhost:3001', reuseExistingServer: false },
  ],
});
