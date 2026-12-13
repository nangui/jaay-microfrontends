import { existsSync, readFileSync } from 'node:fs';
import { contentSecurityPolicy, publicConfig } from './public-config';

// The host's own Vue, published by `pnpm federation` (federation.config.mjs).
const entryFile = 'public/federation/remoteEntry.json';
if (!existsSync(entryFile)) throw new Error('Run `pnpm federation` before Nuxt: the host must publish its Vue first');
const hostEntry = JSON.parse(readFileSync(entryFile, 'utf8'));
const config = publicConfig(process.env);
const vueFile = hostEntry.shared.find((s: { packageName: string }) => s.packageName === 'vue').outFileName;

export default defineNuxtConfig({
  compatibilityDate: '2026-12-10',
  ssr: false,
  css: [
    '@fontsource/fraunces/500.css',
    '@fontsource/fraunces/700.css',
    '@fontsource/ibm-plex-sans/400.css',
    '@fontsource/ibm-plex-sans/500.css',
    '@fontsource/ibm-plex-sans/600.css',
    '@fontsource/ibm-plex-mono/500.css',
    '@jaay/design-tokens/tokens.css',
    '~/assets/base.css',
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'Jaay',
      meta: [
        // First in the head, so it governs every script after it (a meta CSP ignores frame-ancestors)
        { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(config), tagPriority: -100 },
        { name: 'description', content: 'La caisse et le carnet de votre boutique, sur votre téléphone.' },
      ],
      script: [
        // Must come before Nuxt's entry module so the bare "vue" import resolves.
        { type: 'importmap', innerHTML: JSON.stringify({ imports: { vue: `/federation/${vueFile}` } }), tagPriority: 'critical' },
      ],
    },
  },
  vite: { build: { rollupOptions: { external: ['vue'] } } },
  // Nuxt adds its own import map for the entry chunk; Firefox allows only one per page, ours.
  experimental: { entryImportMap: false },
  runtimeConfig: { public: config },
});
