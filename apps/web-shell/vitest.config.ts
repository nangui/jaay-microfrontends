import { defineConfig } from 'vitest/config';

// Unit tests of the plain modules under app/utils; Nuxt itself is not started.
export default defineConfig({ test: { include: ['test/**/*.test.ts'], environment: 'node' } });
