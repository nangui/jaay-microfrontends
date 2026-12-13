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

The theme in `src/theme/tokens.ts` is generated from `packages/design-tokens/tokens.json` by `pnpm tokens:mobile` at the repository root.
