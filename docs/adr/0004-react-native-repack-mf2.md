# 0004 · React Native: Re.Pack 5 and Module Federation 2, React Native 0.88

*2026-12-11 · Accepted · spike 3*

## Context

The React Native app must load modules (screens) served remotely, without republishing the app. The spec picks Re.Pack 5 and Module Federation 2 without pinning the React Native version.

## Decision

- Host and modules use `Repack.plugins.ModuleFederationPluginV2` (Re.Pack 5.5, Rspack 1.7, `@module-federation/enhanced` 2.9). Each module is a JavaScript-only project, with no native code, that publishes `/<platform>/mf-manifest.json`.
- `react` and `react-native` are shared as singletons, loaded eagerly in the host, at the host's exact version.
- The host loads a module with `React.lazy(() => import('credit/CreditScreen'))`, inside a `Suspense` and an error boundary.
- **React Native 0.88** (0.88.2 in the spike), not 0.89.
- `dts: false` in the Module Federation config.

## Consequences

- Checked on the iOS simulator and the Android emulator: the module's screen renders and reacts.
- The React Native version follows what Re.Pack accepts; moving to 0.89 waits for a compatible Re.Pack release.
- Each module adds `@react-native/js-polyfills` at the React Native version.
- An unreachable module must not break the host: the error boundary is mandatory.
- The app only loads the modules active for its shop, but the real barrier is the API: it refuses the data of an inactive module. Bundles are served over HTTPS only.
- First native builds are long (about 10 min per platform): plan for it in CI and demos.

## Alternatives considered

- **React Native 0.89**: Re.Pack 5.5.0's iOS native code does not compile (`RCTBridge.jsCallInvoker` is missing).
- **Module Federation type sync enabled**: in development it opens a WebSocket before React Native is ready, and the app crashes on launch.
