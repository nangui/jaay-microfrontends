# Mobile modules hosting

Static site of the Vercel project `jaay-mobile-modules` (ADR 0012). It serves the React Native remotes to the host at `/rn/<module>/<platform>/mf-manifest.json`.

| Command | What it does |
| --- | --- |
| `node build.mjs` | Installs each remote from its own lockfile, bundles it for iOS and Android, and fills `dist/rn/` |
| `node --test` | Tests the build script |

The host reads these files when it is built with `JAAY_MODULES_URL` set to the site's address. To try a local build in the host, serve `dist/` (for example `python3 -m http.server 9090 --directory dist`) and start the host with `JAAY_MODULES_URL=http://localhost:9090`.
