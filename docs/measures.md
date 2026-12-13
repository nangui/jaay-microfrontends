# Measures

## Web

Baseline measured on 2026-12-13, before any size work. Commit measured: `0d4df9d` (local build); production as deployed that day.

### Method

Bundle sizes, after a local production build:

```sh
pnpm build:web
pnpm bundle:report          # markdown table
pnpm bundle:report --json   # same data as JSON
node --test tools/bundle/report.test.mjs
```

The report lists every `.js` and `.css` file in `apps/web-shell/.output/public` (host), `apps/web-modules/dist` and `apps/web-admin/dist` (remotes), with raw bytes, gzip (`node:zlib`, level 9) and brotli (`node:zlib`, quality 11). Fonts are not in it; Lighthouse counts them below.

Host JavaScript by dependency: build the host once with client source maps, without committing the change, then attribute every minified byte to the package of its mapped source.

```sh
# temporary: add `sourcemap: { client: 'hidden' },` to apps/web-shell/nuxt.config.ts
pnpm --filter @jaay/web-shell build
node tools/bundle/attribute.mjs apps/web-shell/.output/public/_nuxt
git checkout apps/web-shell/nuxt.config.ts && pnpm --filter @jaay/web-shell build
```

`'hidden'` source maps leave the chunk names and contents unchanged, so the attribution applies to the normal build.

Lighthouse 13.8.0, local Chrome 159, headless, performance category only, against production. Three runs per page and preset; each metric is the median of its three values.

```sh
npx lighthouse@13.8.0 https://jaay-web-eight.vercel.app/ --only-categories=performance \
  --output=json --output-path=home-mobile-1.json --quiet --chrome-flags="--headless=new"
# desktop: add --preset=desktop; login page: https://jaay-web-eight.vercel.app/connexion
```

The shop space (`/espace`) needs a login, so it was not measured in production; its first view below comes from the built HTML and the code.

### Bundle sizes (KiB)

| App | File | Raw (KiB) | Gzip (KiB) | Brotli (KiB) |
| --- | --- | ---: | ---: | ---: |
| web-shell | _nuxt/B4oLPz2s.js | 0.5 | 0.3 | 0.3 |
| web-shell | _nuxt/BA4EV9La.js | 1.9 | 1.1 | 1.0 |
| web-shell | _nuxt/BCxWZ-0a.js | 2.3 | 1.3 | 1.2 |
| web-shell | _nuxt/C3WnAktz.js | 2.7 | 1.2 | 1.0 |
| web-shell | _nuxt/Cg-fABsi.js | 4.0 | 1.7 | 1.4 |
| web-shell | _nuxt/CMiYQJzm.js | 4.6 | 2.2 | 1.9 |
| web-shell | _nuxt/connexion.DVSAhq9Y.css | 0.3 | 0.2 | 0.2 |
| web-shell | _nuxt/CxRDa873.js | 0.2 | 0.2 | 0.2 |
| web-shell | _nuxt/CzZA7toi.js | 11.8 | 4.8 | 4.3 |
| web-shell | _nuxt/entry.CRoZFNnz.css | 14.3 | 2.8 | 2.5 |
| web-shell | _nuxt/error-404.Dfp6xIjV.css | 2.6 | 0.9 | 0.8 |
| web-shell | _nuxt/error-500.DMgTmEKi.css | 1.9 | 0.7 | 0.6 |
| web-shell | _nuxt/espace.we3zUJlO.css | 1.6 | 0.6 | 0.5 |
| web-shell | _nuxt/Ko4TuE-o.js | 18.9 | 7.4 | 6.8 |
| web-shell | _nuxt/pages.a1_lOXwJ.css | 1.5 | 0.5 | 0.5 |
| web-shell | _nuxt/pR_hDsuG.js | 78.3 | 28.4 | 25.5 |
| web-shell | _nuxt/RemoteModule.CMdTjvbt.css | 0.2 | 0.1 | 0.1 |
| web-shell | _nuxt/y6-8LcaY.js | 95.3 | 30.0 | 26.8 |
| web-shell | _nuxt/YUdLOYnw.js | 0.5 | 0.3 | 0.3 |
| web-shell | federation/vue.JazDwEZSPG.js | 129.8 | 50.6 | 45.2 |
| web-shell | **total** | 373.3 | 135.4 | 120.8 |
| web-modules | ModulesPage-NOL2BM6A.js | 25.2 | 9.0 | 8.1 |
| web-modules | vue.JazDwEZSPG.js | 129.8 | 50.6 | 45.2 |
| web-modules | **total** | 155.0 | 59.6 | 53.3 |
| web-admin | AdminPage-NVGOITQY.js | 20.7 | 7.2 | 6.4 |
| web-admin | vue.JazDwEZSPG.js | 129.8 | 50.6 | 45.2 |
| web-admin | **total** | 150.5 | 57.8 | 51.6 |

The host serves 60 font files besides (`@fontsource`, woff2 and woff); a page loads only the faces it uses.

### Host JavaScript by dependency (minified bytes)

| Chunk | What it is | Content |
| --- | --- | --- |
| y6-8LcaY.js (97,572) | `RemoteModule.vue` | `@softarc/native-federation-orchestrator` 96,056, of which an inlined copy of `semver` 7.8.6 21,862; app code 810 |
| pR_hDsuG.js (80,211) | Nuxt entry, router, `app.vue` | `nuxt` 39,821; `vue-router` 23,816; `hookable` 3,363; `ufo` 3,066; Nuxt generated 2,331; `h3` 1,485; `nostics` 890; `defu` 641; others under 600 |
| Ko4TuE-o.js (19,339) | head management | `unhead` 17,731; `nuxt` 672; `@unhead/vue` 543 |
| CzZA7toi.js (12,117) | session, API and realtime clients, `AppIcon` | `openapi-fetch` 6,453; app code 4,467; `nuxt` 545 |
| CMiYQJzm.js (4,716) | page `/` and `money.ts` | app code 3,537 |
| Cg-fABsi.js, C3WnAktz.js (6,885) | Nuxt error pages | `nuxt` |
| BCxWZ-0a.js (2,396) | page `/connexion` | app code |
| BA4EV9La.js (1,954) | layout `espace` | app code |
| others (1,202) | pages `/espace`, `/admin`, middleware `signed-in` | app code |

Vue itself is not in these chunks: the host loads it from `federation/vue.JazDwEZSPG.js` (129.8 KiB raw) through its import map.

### What loads on first view

`/` (public page), observed by Lighthouse in production, transfer bytes:

| Kind | Files | Transfer (KiB) |
| --- | --- | ---: |
| Fonts | IBM Plex Sans 600 (23.9), 500 (23.8), 400 (22.2), Fraunces 700 (17.9), IBM Plex Mono 500 (14.7) | 102.5 |
| JavaScript | shared Vue (52.8), Nuxt entry (29.7), session and API chunk (5.0), page `/` (2.3), page `/connexion` prefetched (1.5) | 91.4 |
| CSS | entry (3.1), pages (0.7), connexion (0.5) | 4.3 |
| Other | HTML (1.2), favicon (1.1), prefetches of the `espace` layout, its CSS and the middleware (2.4) | 4.7 |

`/connexion` loads the same JavaScript (the `/` page chunk instead of the `/connexion` one, 91.3 KiB), three font faces (64.0 KiB) and 4.4 KiB of CSS.

`/espace` (shop space), from the prerendered HTML and the code, not observed: the entry, the session and API chunk, the `RemoteModule` chunk with the federation orchestrator, the `unhead` chunk, the `espace` page, layout and middleware, the CSS, shared Vue, then the commerce remote's `ModulesPage` (9.0 KiB gzip), after the host's and both remotes' `remoteEntry.json`. Sum of the JavaScript and CSS: 378.0 KiB raw, 135.4 KiB gzip, 121.1 KiB brotli, against 240.4 KiB raw, 89.3 KiB gzip, 79.8 KiB brotli for `/`. `/admin` is the same with the back-office remote.

From `/`, the other pages, the `espace` layout and middleware and the Nuxt error pages load later, on demand.

### Lighthouse medians (production)

| Page | Preset | Score | FCP | LCP | TBT | CLS | Transfer |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | mobile | 100 | 918 ms | 918 ms | 20 ms | 0 | 202.9 KiB |
| `/` | desktop | 100 | 252 ms | 252 ms | 0 ms | 0.012 | 202.8 KiB |
| `/connexion` | mobile | 100 | 907 ms | 907 ms | 13 ms | 0 | 164.4 KiB |
| `/connexion` | desktop | 100 | 268 ms | 268 ms | 0 ms | 0 | 164.4 KiB |

One run of `/` on mobile, the first of the batch, scored 76 with a TBT of 1,232 ms; the other two scored 100 with 20 ms and 2 ms.

### What weighs most

On the first view of `/`, by transfer bytes:

1. Fonts: 102.5 KiB, five faces, more than all the JavaScript.
2. Shared Vue: 52.8 KiB (129.8 KiB raw).
3. Nuxt entry: 29.7 KiB (78.3 KiB raw), mostly `nuxt` and `vue-router`.
4. Session and API chunk: 5.0 KiB, half of it `openapi-fetch`.

On the first view of `/espace`, on top of the shared part: the federation orchestrator chunk, 30.0 KiB gzip (95.3 KiB raw, of which 21.9 KB is an inlined `semver`); the `unhead` chunk, 7.4 KiB gzip; the commerce remote, 9.0 KiB gzip.

Other facts seen while measuring:

- Production serves the shared Vue (`/federation/vue.JazDwEZSPG.js`) with `Cache-Control: public, max-age=0, must-revalidate`, although its name carries a hash. The host's `/_nuxt/` files and the remotes' `.js` files are `immutable` for a year.
- Fixed on 2026-12-13: `apps/web-shell/vercel.json` now caches the hashed files under `/federation/` (the shared Vue) `immutable` for a year; `remoteEntry.json` and `importmap.json` stay revalidated. Verified in production after PR 8: `curl -sI https://jaay-web-eight.vercel.app/federation/vue.JazDwEZSPG.js` answers `public, max-age=31536000, immutable`, and `remoteEntry.json` keeps `max-age=0, must-revalidate`.
- Lighthouse after PR 8, `/`, mobile, median of 3: score 100, LCP 905 ms, transfer 178.9 KiB (was 202.9), fonts 78.8 KiB (was 102.5).
- Production brotli is weaker than the local measure: Vue arrives in 54,106 bytes (Lighthouse transfer size, headers included), against 46,267 at brotli quality 11 and 51,822 at gzip level 9.
- Each remote's `dist` holds its own copy of Vue (129.8 KiB); the remote entries in production name the same file as the host's.

### Fonts

Fixed on 2026-12-13: the host ships four faces, Fraunces 700, IBM Plex Sans 400 and 600, IBM Plex Mono 500 (`docs/design/tokens.md`). IBM Plex Sans 500 and Fraunces 500 are gone; amounts (`.num`) ask for Mono 500 only, never a synthesized bold. `e2e/fonts.spec.ts` fails if a text on `/`, `/connexion` or `/espace` asks for another face or if another font file loads.

Font files downloaded on first view, local build, fresh browser context per page, same on Chromium, Firefox and WebKit (latin woff2, bytes of the response bodies):

| Page | Before (KiB) | After (KiB) | Faces after |
| --- | ---: | ---: | --- |
| `/` | 101.7 | 78.1 | Sans 400, Sans 600, Fraunces 700, Mono 500 |
| `/connexion` | 63.5 | 63.5 | Sans 400, Sans 600, Fraunces 700 |
| `/espace` | 78.1 | 78.1 | Sans 400, Sans 600, Fraunces 700, Mono 500 |

On `/`, IBM Plex Sans 500 (23.6 KiB) loaded for the unit of the plan prices. The host now serves 42 font files instead of 60.

### Budget

CI fails when a web bundle grows more than 5 % past this baseline. `tools/bundle/budget.json` holds the limits in gzip bytes (level 9): a total per app, and a cap on the largest file for each stable name pattern (shared Vue, each remote's page, the host's `_nuxt/*.js` chunks and entry CSS). A pattern that matches no file fails too, so a renamed file cannot leave the budget unnoticed.

```sh
pnpm build:web
pnpm bundle:budget                          # table: measured, budget, margin
node --test 'tools/bundle/*.test.mjs'       # includes a copy of the build with one file inflated
```

To grow a bundle on purpose, raise `budget.json` in the same commit as the change and give the reason in the commit message. When a fix makes a bundle smaller, lower the budget with it.

Budget raised on 2026-12-13: web-admin `AdminPage-*.js` 7,655 B gzip before, 7,710 B after, budget 7,705 B to 8,096 B (after + 5 %), because the views now take injected services and the exposed page only provides them (Task 9 quater).

Budget raised on 2026-12-13: web-shell largest `_nuxt/*.js` chunk (the entry) 31,207 B gzip before, 32,635 B after, budget 32,298 B to 34,267 B (after + 5 %), because the services plugin builds the API client at start-up, so the client now ships in the entry; the host's total is unchanged at 135.8 KiB (Task 9 quater).

## Mobile

Measured later (J19).
