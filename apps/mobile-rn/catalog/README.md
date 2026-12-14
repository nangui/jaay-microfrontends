# Jaay, React Native remote: Catalogue & stock

A Module Federation 2 remote (ADR 0004) that exposes `./CatalogScreen`: the shop's products, their stock and alerts. The manager adjusts the stock one unit at a time; the cashier reads. JavaScript only, no native code.

`CatalogScreen({ api })` receives the host's API client, already signed in: the remote holds no token. It builds its service on that client (ADR 0011). The design tokens, formats and contract types come from the host's sources (`../host/src`), bundled into the remote.

It lives outside the pnpm workspace, like the host, with its own lockfile.

## Commands

Run from this folder.

- Install: `pnpm install --ignore-workspace`
- Tests: `pnpm test`; types: `pnpm typecheck` (reads the host's sources, so install the host too)
- Dev server for the host: `pnpm start` (port 9002)
- Production build: `pnpm bundle:ios`, `pnpm bundle:android`. The remote is `build/generated/<platform>/`: `mf-manifest.json`, `catalog.container.js.bundle` and chunks named with their content hash.
