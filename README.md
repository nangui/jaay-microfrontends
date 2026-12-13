# Jaay: a mobile and web micro-frontends lab

One small multi-tenant shop SaaS (stock, till, customer credit), built as micro-frontends in three standalone mobile stacks (React Native, Flutter, KMP + Compose), a Nuxt back office and a NestJS API, in 21 days.

**Status: the foundation is live.** The API, the web host and its two remotes run in production. Shops sign up, subscribe to a paid module through Polar's sandbox, and see it switch on live. The mobile apps come next.

## Production

| App | Address |
|---|---|
| Web (shop space and back office) | https://jaay-web-eight.vercel.app |
| API | https://jaay-api.vercel.app (`/health`) |
| Shop remote | https://jaay-web-modules.vercel.app/remoteEntry.json |
| Back-office remote | https://jaay-web-admin.vercel.app/remoteEntry.json |

Payments run in Polar's sandbox: no real money moves. How it is deployed, and the real check: [docs/deploy.md](docs/deploy.md).

## Repository

| Path | What |
|---|---|
| `apps/api` | NestJS API: auth, shops, modules, Polar billing and webhooks, realtime over WebSocket. Drizzle on Postgres with Row Level Security. |
| `apps/web-shell` | Nuxt host, a static SPA that loads the remotes with Native Federation |
| `apps/web-modules` | Remote: the shop space (modules, team, billing) |
| `apps/web-admin` | Remote: the platform back office |
| `packages/contract` | OpenAPI contract and its generated types |
| `packages/design-tokens` | Design tokens shared by every app |
| `packages/web-kit` | Vue components and helpers shared by the web remotes |
| `e2e` | Playwright end-to-end tests of the web apps |
| `tools/guards`, `.githooks`, `evals` | Commit guards (secrets, size) and harness checks |
| `spikes` | Throwaway spikes behind the ADRs ([results](spikes/RESULTS.md)) |

## Run locally

Needs Node 24, pnpm 10 and Docker.

```sh
pnpm install
cp .env.example .env.local        # fill in the values; never commit them
docker compose --env-file .env.local up -d   # Postgres on port 5433
node tools/guards/install.mjs     # git hooks, once per clone
```

The quickest way to see everything running is the end-to-end suite. It builds nothing itself, so build first:

```sh
pnpm build:web       # API and the three web apps
pnpm test:e2e:web    # fresh database, API on :3000, remotes on :4201 and :4202, host on :3001
```

It migrates and seeds its own database and fakes Polar, so it needs no account.

## Tests

| Command | Runs |
|---|---|
| `pnpm --filter ./apps/<app> test` | Unit and integration tests of one app (Vitest). The API's need the local Postgres. |
| `pnpm test:contract` | The OpenAPI contract is valid |
| `pnpm test:e2e:web` | Web end-to-end on Chromium, Firefox and WebKit |
| `pnpm test:guards` | Guards and harness checks |

CI on GitHub runs the guards on every push, and the web job (unit tests, build, end-to-end) when the API, the web apps or the packages change.

## Docs

- Design, in French: [docs/superpowers/specs/2026-12-10-mobile-microfrontend-lab-design.md](docs/superpowers/specs/2026-12-10-mobile-microfrontend-lab-design.md)
- Current plan, in French: [docs/superpowers/plans/2026-12-11-socle-j8-j11.md](docs/superpowers/plans/2026-12-11-socle-j8-j11.md)
- Decisions: [docs/adr/](docs/adr/README.md)
- Deployment: [docs/deploy.md](docs/deploy.md)
- Accounts and regions: [docs/accounts.md](docs/accounts.md)

MIT license.
