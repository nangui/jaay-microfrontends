# 0012 · Mobile modules hosting: one static Vercel project for the React Native remotes

*2026-12-14 · Proposed · mobile, task 12*

## Context

The React Native host (`apps/mobile-rn/host`) loads its business modules as Module Federation 2 remotes with Re.Pack (ADR 0004). The first one is the catalog (`apps/mobile-rn/catalog`). A remote is built once per platform: the iOS and Android outputs differ. Each build gives an `mf-manifest.json`, a container (`catalog.container.js.bundle`) and chunks. Re.Pack resolves every chunk URL relative to the manifest URL, so the files only need to stay together.

The host bakes the base address of the modules into its bundle at build time (`JAAY_MODULES_URL`). It fetches the files from native code, not from a browser, so no CORS header is needed.

## Decision

- **One Vercel project, `jaay-mobile-modules`, for every React Native remote.** Its root directory is `apps/mobile-rn/vercel`. It serves a static site and has no function.
- **One path per module and platform**: `<JAAY_MODULES_URL>/rn/<module>/<platform>/mf-manifest.json`. The host reads the manifest of its own platform.
- **The build is a script, `build.mjs`.** For each remote, it installs from the remote's own lockfile (`--ignore-workspace --frozen-lockfile`), bundles iOS and Android, and copies the manifest, the container and the chunks into `dist/rn/<module>/<platform>/`. Source maps, `mf-stats.json` and the unused entry bundle are left out.
- **Caching.** The manifest and the container have fixed names: they are revalidated on every request. The chunks carry a content hash in their name (`[name].[contenthash:8].chunk.bundle`): they are cached for a year as immutable.
- **Local development.** When `JAAY_MODULES_URL` is empty, the host reads each remote from its own dev server: `http://localhost:9002` for the catalog, `10.0.2.2` on the Android emulator. A production build of the host must set the variable.
- **CI** builds the catalog for both platforms with the same script and runs its tests, next to the host job.

## Consequences

- A remote ships without a new host build or a store release, as long as its exposed names and shared versions stay compatible. The next opening of the module after a deployment loads the new manifest.
- Every deployment rebuilds every React Native remote. With one remote this costs nothing; with several, a change to one still rebuilds all.
- An old chunk disappears when a new deployment replaces the site. An app that read the old manifest just before a deployment can fail to load a chunk; it shows the module's error screen, and « Réessayer » reads the new manifest.
- The modules are public files, like the web remotes. They hold no secret: the remote gets the host's API client and never sees a token.

## Alternatives considered

- **One Vercel project per React Native remote**, like the web remotes (ADR 0009): each module would deploy on its own, at the cost of one project per module. With a single remote today, one project is simpler. Splitting later only changes `JAAY_MODULES_URL` paths.
- **Serving the remotes from the web modules project**: it would mix two build toolchains (pnpm workspace and standalone React Native projects) in one deployment, and tie mobile releases to web releases.
- **Shipping the modules inside the app binary**: no network at first open, but a module change would need a store release, which removes the point of remote modules.
