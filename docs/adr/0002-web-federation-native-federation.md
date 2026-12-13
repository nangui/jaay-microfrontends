# 0002 · Native Federation for the Nuxt web micro-frontends

*2026-12-11 · Accepted · spike 1 · amended 2026-12-13: remote components as `.vue` files*

## Context

The Nuxt web app (SPA, `ssr: false`) must load modules shipped separately (one per domain) at runtime, without loading Vue more than once. Native Federation's documentation only covers the esbuild adapter: not Vite, Vue or Nuxt.

## Decision

- Remotes are built with Native Federation's esbuild adapter (`@softarc/native-federation` 4.12, adapter 4.5). They expose their components and share `vue` as a singleton with a strict version.
- The Nuxt host publishes its own copy of Vue with a small Native Federation build, marks `vue` as external in Vite, and an import map placed before Nuxt's entry script makes it available.
- The host calls `initFederation(…, { hostRemoteEntry })`, then `loadRemoteModule`.
- Remote components, and the shared ones in `packages/web-kit`, are `.vue` files with `<script setup lang="ts">` (amended 2026-12-13: render functions were hard to read). `unplugin-vue` compiles them as a plugin of the esbuild adapter, in production mode so no local file path ships, and as a Vite plugin in Vitest. `vue-tsc` checks templates and types.
- Styles stay outside the components, in TypeScript modules that add a `<style>` element: no `<style>` block in a `.vue` file, since Native Federation would not load the CSS file esbuild emits beside the bundle.

## Consequences

- Checked locally and on Vercel, in Chromium, Firefox and WebKit: the remote component renders, reacts, and Vue is downloaded once.
- The host and every remote must use the exact same Vue version: one version declared for the whole pnpm workspace (ADR 0001), upgraded everywhere at once.
- Hiding a module in the UI is not enough: the API refuses the data of a module that is not active for the shop.
- The page holds two import maps (Nuxt adds its own): browsers must accept that, which the three engines tested do.
- Left for the foundation: `nuxt dev` and hot reload of a remote.
- A `.vue` component adds about 0.2 KB gzipped to a remote's bundle compared with its render function.
- Remotes are served from another origin: a CORS header is required, and Vercel's preview protection must let the host through.

## Alternatives considered

- **Letting remotes reuse the host's Vue without a host-side build**: the Nuxt host is not built by Native Federation, so nothing publishes its Vue, and each remote loads its own.
- **Remote components written as render functions (`h`)**: used by the spike and the foundation until 2026-12-13, since the adapter documents no `.vue` loader. Replaced by `.vue` files: templates are easier to read and review, and `vue-tsc` checks them.
