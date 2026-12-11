// Nest's SWC recipe for Vitest: SWC keeps decorator metadata, which Nest's injection needs.
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { root: './', include: ['test/**/*.test.ts'] },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
