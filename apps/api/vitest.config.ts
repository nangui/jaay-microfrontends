// Nest's SWC recipe for Vitest: SWC keeps decorator metadata, which Nest's injection needs.
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: './',
    include: ['test/**/*.test.ts'],
    // One fresh, migrated database per run (local Docker Postgres or the CI service)
    globalSetup: ['test/support/global-setup.ts'],
    fileParallelism: false,
    // Test-only signing key; the real one is JWT_SECRET in .env.local and on Vercel.
    env: {
      JWT_SECRET: 'test-only-jwt-secret-not-used-anywhere-else',
      POLAR_MODE: 'fake',
      POLAR_WEBHOOK_SECRET: 'test-only-polar-webhook-secret',
      WEB_URL: 'http://localhost:3001',
    },
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
