# 0002 · Native Federation for the Nuxt web micro-frontends

*2026-12-11 · Accepted · spike 1*

## Context

The Nuxt web app (SPA, `ssr: false`) must load modules shipped separately (one per domain) at runtime, without loading Vue more than once. Native Federation's documentation only covers the esbuild adapter: not Vite, Vue or Nuxt.

## Decision

- Remotes are built with Native Federation's esbuild adapter (`@softarc/native-federation` 4.12, adapter 4.5). They expose their components and share `vue` as a singleton with a strict version.
- The Nuxt host publishes its own copy of Vue with a small Native Federation build, marks `vue` as external in Vite, and an import map placed before Nuxt's entry script makes it available.
- The host calls `initFederation(…, { hostRemoteEntry })`, then `loadRemoteModule`.

## Consequences

- Checked locally and on Vercel, in Chromium, Firefox and WebKit: the remote component renders, reacts, and Vue is downloaded once.
- The host and every remote must use the exact same Vue version: one version declared for the whole pnpm workspace (ADR 0001), upgraded everywhere at once.
- Hiding a module in the UI is not enough: the API refuses the data of a module that is not active for the shop.
- The page holds two import maps (Nuxt adds its own): browsers must accept that, which the three engines tested do.
- Left for the foundation: `.vue` files in remotes (an esbuild Vue plugin, untested), `nuxt dev` and hot reload of a remote.
- Remotes are served from another origin: a CORS header is required, and Vercel's preview protection must let the host through.

## Alternatives considered

- **Letting remotes reuse the host's Vue without a host-side build**: the Nuxt host is not built by Native Federation, so nothing publishes its Vue, and each remote loads its own.
- **Remote components written as render functions (`h`)**: used for the spike only, since no `.vue` loader is documented.
