# Spike results

Throwaway code: it validates a technology before the product relies on it.

## Spike 1: Native Federation on a Nuxt SPA

**Criterion.** The Nuxt host (`ssr: false`) loads at runtime a Vue component exposed by a remote served from another origin, and Vue is loaded only once.

**Result: passed, locally and on Vercel**, with no fallback to `@module-federation/vite`.

- The host (`localhost:4200`) loads the remote's (`localhost:4201`) `CreditTile` component. The component renders and reacts to clicks.
- Vue is downloaded once, from the host (`/federation/vue.<hash>.js`). The remote reuses the host's copy.
- Checked with Playwright, headed, in Chromium, Firefox and WebKit: `node spikes/nuxt-native-federation/check.mjs`, once both servers are running.

**On Vercel (12/10)**: same result in all three browsers with two static deployments on two separate projects (`jaay-nf-spike-host` and `jaay-nf-spike-remote`, hence two origins). The remote serves its files with `Access-Control-Allow-Origin` through `vercel.json`.

### Versions

Nuxt 4.7.1, Vue 3.5.47, `@softarc/native-federation` 4.12.0, `@softarc/native-federation-esbuild` 4.5.0, `@softarc/native-federation-orchestrator` 4.11.0.

### How it works

1. **Remote**: built by the Native Federation esbuild adapter. It exposes `./CreditTile` and shares `vue` (singleton, strict version). It is served with the `Access-Control-Allow-Origin` CORS header.
2. **The host's Vue**: a small Native Federation build on the host side publishes the host's Vue to `public/federation/`, with its `remoteEntry.json`.
3. **Nuxt**: `vue` is marked external in the Vite build (`rollupOptions.external`). An import map, placed before Nuxt's entry script, points `vue` to the file published in step 2.
4. **Loading**: on mount, the host calls `initFederation({ credit: <remoteEntry url> }, { hostRemoteEntry: '/federation/remoteEntry.json' })`, then `loadRemoteModule('credit', './CreditTile')`. Since the Vue version is the same on both sides, the remote uses the host's Vue.

### Pitfalls

- **The docs cover neither Vite, Vue nor Nuxt.** The only official adapter is esbuild. They also don't say how a host not built by Native Federation shares its dependencies. The approach above (a Native Federation build on the host side, Vue external in Nuxt) is ours.
- **Versions**: esbuild adapter 4.5.0 requires `@softarc/native-federation` ~4.12.0. The newer 4.13.0 triggers a version warning.
- **The builder requires a `tsconfig.json`**, even for a plain JavaScript project.
- **With no exposed module, the builder requires an entry point** (`entryPoints`): it uses it to find the dependencies in use. The host gives it a one-line file, `import 'vue'`.
- **No documented `.vue` loader** for the esbuild adapter. The remote's component is written with a render function (`h`). `.vue` files will need an esbuild Vue plugin, not tested here.
- **Two import maps on the page**: Nuxt 4 already adds its own (`#entry`), so browsers must accept several import maps. This works in all three Playwright 1.65 engines. For older browsers, the docs suggest `es-module-shims`.
- **The Vue version must be identical** in the host and the remotes (`strictVersion`). Remotes must follow the host's Vue upgrades.
- **Not tested**: `nuxt dev` (only `nuxt generate` was) and hot reload of the remote.
- **Vercel preview protection**: by default, preview URLs require a Vercel login (302 redirect), which makes the remote unreachable for the host. For the spike, Adonaï turned off "Vercel Authentication" on both projects. The product needs a rule for this (task 11).
- **First deployment to production**: the first `vercel deploy` of a new project goes to production, not preview. Both spike projects therefore also have a public `.vercel.app` address.
- **A 404 error** sometimes shows up in Chromium, locally and on Vercel, probably `favicon.ico`. It doesn't reproduce when the page's responses are logged.

## Spike 2: Nest `platform-node` and realtime on Vercel

**Criterion.** A Nest 12.3+ API on `@nestjs/platform-node`, deployed to Vercel, answers `GET /health`, and a client receives a message pushed by the server over WebSocket from the deployed URL.

**Result: passed over WebSocket**, but not with Nest's WebSocket gateways. The Server-Sent Events fallback works too.

- On Vercel, `GET /health` answers. The WebSocket client receives the welcome message, then a "module activated" message the server sends on its own. A message triggered by another request (`POST /activate`) also arrives. Three runs, same result.
- SSE (`@Sse()`): messages stream on Vercel.
- Check: `node spikes/nest-platform-node/check.mjs <url>` (locally: `pnpm build && pnpm start`, then without an argument).

### Versions

Nest 12.6.3 (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-node`), `ws` 8.23.2, TypeScript 5.9.3, Node 24.

### How it works

1. **Vercel entry**: `api/server.ts` starts Nest without `listen()` (`app.init()`) and exports its HTTP server (`export default app.getHttpServer()`), as the Vercel WebSocket docs require. A `vercel.json` rule sends every path to this file.
2. **WebSocket**: a Nest service (`RealtimeService`) attaches a `ws` server to Nest's HTTP server with `{ server, path: '/ws' }`. The rest of the API pushes messages through this service.
3. **Locally**: `src/main.ts` starts the same application with `app.listen()`.

### Pitfalls

- **Nest WebSocket gateways don't work on Vercel.** With `@nestjs/platform-ws` (`WsAdapter`), Vercel passes the upgrade request on as a plain `GET`, and Nest answers 404. On the same server, a `ws` attached with `{ server }` works. The `WsAdapter` handles upgrades itself (`noServer`), and Vercel hands it nothing. Controls run: the Vercel docs example alone, then behind a rewrite rule, then attached to Nest's server; all three work.
- **Nest's "zero config" start on Vercel** (`src/main.ts` with `app.listen()`) serves HTTP and SSE, but not WebSocket. The `api/server.ts` entry is needed.
- **Several instances**: the Vercel docs warn that a connection stays on one instance, and that another request or a reconnection can land on another instance. In our runs everything landed on the same instance (little traffic), but nothing guarantees it. For the flagship demo, activation must go through a relay shared across instances (for example Postgres `LISTEN/NOTIFY` on Neon, or Redis). To be decided in the foundation plan.
- **Duration**: a WebSocket or SSE connection closes at the function's maximum duration, 300 s on Hobby. Apps must reconnect (the Vercel docs give an example).
- **Nest libraries that assume Express or Fastify**: the testing module creates an Express app unless given `new NodeAdapter()`; the `@nestjs/mercurius` GraphQL driver requires Fastify; so do route constraints (`@RouteConstraints`). The Nest docs give no complete list.
- **Deployment**: with `"framework": null`, Vercel requires a non-empty static output folder (`vercel.json` creates one). The CLI hit several network errors ("fetch failed"); rerunning was enough.

## Spike 3: Re.Pack 5 and Module Federation 2

**Criterion.** A React Native host app loads a screen exposed by a remote served over HTTP, on the iOS simulator and the Android emulator.

**Result: passed on both platforms**, with React Native 0.88.2 (not 0.89).

- The host (`host/`, dev server on port 8081) shows the remote's `CreditScreen` (`remote/`, port 9001, JavaScript only, no native code). The remote builds its iOS or Android version on demand and publishes `/<platform>/mf-manifest.json`.
- iOS: iPhone 16 Pro simulator (Xcode 26.6). Android: `Medium_Phone` emulator (Android 17). On Android, the remote's button reacts to taps (counter checked with `uiautomator`).
- Run: `pnpm install --ignore-workspace` in `host/` and `remote/`; `npx react-native start --port 9001` in `remote/`; `npx react-native start` in `host/`; then `pod install` and `npx react-native run-ios`, or `npx react-native run-android` (JDK 17). On Android, `adb reverse tcp:9001 tcp:9001` for the remote's port.

### Versions

React Native 0.88.2, React 19.3.0, Re.Pack 5.5.0 (Rspack 1.7), `@module-federation/enhanced` 2.9.7, `@react-native-community/cli` 21.1.2.

### How it works

1. Host and remote use `Repack.plugins.ModuleFederationPluginV2`. The remote exposes `./CreditScreen`; the host declares it as `credit@http://localhost:9001/<platform>/mf-manifest.json`.
2. `react` and `react-native` are shared as singletons, loaded eagerly (`eager`) in the host, at the host's exact version.
3. The host loads the screen with `React.lazy(() => import('credit/CreditScreen'))`, inside a `Suspense` and an error boundary (the remote can be unreachable).

### Pitfalls

- **Re.Pack 5.5.0 doesn't build on iOS with React Native 0.89**: its native code (`ScriptManager.mm`) uses `RCTBridge.jsCallInvoker`, gone in 0.89 under the new architecture. The spike moved to 0.88.2, the version used by Callstack's official example (super-app-showcase, 0.88.1). To watch before picking the product's version.
- **React Native 0.87 and later**: Re.Pack requires `@react-native/js-polyfills` (or `@react-native/metro-config`) in each project, at the React Native version. The remote adds it.
- **Module Federation type sync**: in dev it opens a WebSocket before React Native is ready ("undefined cannot be used as a constructor"). Turned off with `dts: false` in host and remote.
- **Android SDK 37**: React Native 0.88 builds with `compileSdkVersion = 37` and build-tools 37.0.0. Gradle couldn't download them on its own. Recent `cmdline-tools` and `-Djava.net.preferIPv4Stack=true` for `sdkmanager` were needed.
- **Android 17** asks for access to local network devices on first launch. Without it, the app can't reach the dev servers.
- **JDK**: the Android build uses JDK 17. The machine's default Java (25) isn't the one React Native recommends.
- **Durations**: first iOS build about 10 min, Android about 11 min.
- `repack-init` picked pnpm (detected in the repo); `node-linker=hoisted` in `.npmrc` avoids symlink trouble with React Native.

## Spike 4: KMP, Compose and Play Feature Delivery locally

**Criterion.** An Android app installs a feature module on demand (a Compose screen using Kotlin Multiplatform code), without the Play Store, using `bundletool --local-testing`.

**Result: passed on the Android emulator** (`Medium_Phone`, Android 17).

- `app/`: base module. It requests the `credit` module with `SplitInstallManager`, follows its state, then opens the module's screen by class name.
- `credit/`: feature module delivered on demand (`dist:on-demand`). Its Compose screen shows text from `shared/`.
- `shared/`: Kotlin Multiplatform library (code in `commonMain`, Android target only for this spike).
- Checked on a fresh install: at first "Modules installés : []" and the package has no `credit`. After the tap, the log shows "Split 'credit' installation emulated" and the module's screen opens. After restarting the app, "Modules installés : [credit]".
- Run (JDK 17): `./gradlew :app:bundleDebug`, then `bundletool build-apks --local-testing --bundle app/build/outputs/bundle/debug/app-debug.aab --output app.apks` and `bundletool install-apks --apks app.apks`.

### Versions

Gradle 9.6.0, Android Gradle Plugin 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, `com.google.android.play:feature-delivery-ktx` 2.1.0, bundletool 1.18.3, compileSdk 37.1.

### How it works

1. `bundletool build-apks --local-testing` adds a metadata entry to the manifest. The Play Feature Delivery library reads it and swaps the real manager for a fake one, which installs modules from `/sdcard/Android/data/<app>/files/local_testing`. The app's code doesn't change.
2. `install-apks` installs the base and pushes the modules to that folder. The module isn't installed until the app asks for it.
3. `SplitCompatApplication` in the base and `SplitCompat.installActivity` in the module's activity give access to the module's code and resources right after install.

### Pitfalls

- **AGP 9.5.3 requires Gradle 9.6.0** at least.
- **Compose BOM 2026.12.00** requires compiling against Android 37.1: `compileSdk = 37` plus `compileSdkMinor = 1`, and the `android-37.1` platform installed.
- **Edge to edge**: with targetSdk 35 and later, Android draws under the system bars. The default theme hid the title under the action bar. Fixed with a no-action-bar theme and `safeDrawingPadding()`.
- **The module title** (`dist:title`) must be a string resource of the base module.
- Local testing emulates neither module uninstall nor deferred install (Android documentation).
- This spike only covers module delivery on Android. The iOS side of the KMP stack isn't tested here.
