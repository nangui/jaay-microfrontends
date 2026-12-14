# Jaay, React Native host

The React Native app of the lab: sign-in, the shop's home, and the modules loaded as Module Federation 2 remotes (ADR 0004). React Native 0.88.2, Re.Pack 5.5.0 with Rspack 1.7, React 19.3.

It lives outside the pnpm workspace, with its own lockfile and hoisted `node_modules` (`.npmrc`), as React Native needs.

## Commands

Run from this folder.

- Install: `pnpm install --ignore-workspace`
- Tests: `pnpm test`; types: `pnpm typecheck`
- API types from the contract: `pnpm generate:api` (writes `src/api/schema.d.ts`, checked in CI)
- JavaScript bundles without a simulator: `pnpm bundle:ios`, `pnpm bundle:android` (into `build/`)
- Dev server: `pnpm start`; then `pnpm ios` (after `bundle install` and `bundle exec pod install` in `ios/`) or `pnpm android` (JDK 17)

## Configuration

Set at build time, read in `src/config.ts`. Rspack's `DefinePlugin` (`rspack.config.mjs`) writes them into the bundle as string literals; nothing else from the environment reaches it. A variable comes from the shell, else from the repository's git-ignored `.env.local`.

| Variable | Default | Use |
|---|---|---|
| `JAAY_API_URL` | `http://localhost:3000` on iOS, `http://10.0.2.2:3000` on Android (the Mac seen from the emulator) | The API |
| `JAAY_WEB_URL` | `http://localhost:3001` on iOS, `http://10.0.2.2:3001` on Android (`pnpm --filter ./apps/web-shell dev`) | The web app, opened in the browser by « Créez-le sur le web. » on the sign-in screen |
| `JAAY_MODULES_URL` | empty: each remote's own dev server, `http://localhost:9002` for the catalog (`10.0.2.2` on Android) | Where the module remotes are served: the host reads `<url>/rn/<module>/<platform>/mf-manifest.json` |
| `SENTRY_DSN_MOBILE_RN` | empty: nothing is sent | Sentry project of this app |

Example against production: `JAAY_API_URL=https://jaay-api.vercel.app JAAY_WEB_URL=https://jaay-web-eight.vercel.app pnpm start`.

## Modules

A module with a remote (today the catalog, `../catalog`) is fetched through Module Federation only when its tab opens, so an inactive module is never loaded. The host hands it the signed-in API client. While it loads, the tab shows « Chargement du module… »; if it cannot be fetched, « Impossible de joindre Jaay » with « Réessayer », which asks the federation runtime again. To work on a remote locally, run `pnpm start` in its folder (port 9002) next to the host's dev server.

## Errors

`@sentry/react-native` reports errors when a DSN was given at build time (`src/monitoring.ts`): no tracing, no replay. Source maps and native debug symbols are not uploaded yet.

## Session

Tokens live in the device's secure storage through `react-native-keychain`: the iOS Keychain (after first unlock, this device only) and, on Android, AES-GCM with a key held by the Android Keystore. An expired access token is renewed once for the whole app; only a refused refresh token (`bad_refresh`) signs out.

The theme in `src/theme/tokens.ts` is generated from `packages/design-tokens/tokens.json` by `pnpm tokens:mobile` at the repository root.
