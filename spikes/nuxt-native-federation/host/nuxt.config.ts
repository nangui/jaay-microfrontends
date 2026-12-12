import { readFileSync } from 'node:fs';

// The host's own Vue, published by `pnpm federation` (see federation/).
const hostEntry = JSON.parse(readFileSync('public/federation/remoteEntry.json', 'utf8'));
const vueFile = hostEntry.shared.find((s: { packageName: string }) => s.packageName === 'vue').outFileName;

export default defineNuxtConfig({
  compatibilityDate: '2026-12-10',
  ssr: false,
  app: {
    head: {
      script: [
        // Must come before Nuxt's entry module so the bare "vue" import resolves.
        { type: 'importmap', innerHTML: JSON.stringify({ imports: { vue: `/federation/${vueFile}` } }), tagPriority: 'critical' },
      ],
    },
  },
  vite: {
    build: { rollupOptions: { external: ['vue'] } },
  },
  runtimeConfig: { public: { creditRemote: 'http://localhost:4201/remoteEntry.json' } },
});
