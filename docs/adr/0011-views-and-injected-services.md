# 0011 · Views call injected services, never the API

*2026-12-13 · Accepted · mobile plan, task 9 quater*

## Context

The web views called the API themselves: 16 files, among them `ShopPanel.vue`, `ModulesPage.vue` and the `espace.vue` layout, ran `api.GET(...)` or `api.POST(...)` and read HTTP statuses. Testing a view meant faking the HTTP client and its answers, and every view was tied to the shape of the client and of the routes. The three mobile apps are about to be written and need the same rule from the start.

## Decision

- **One service per domain, without Vue.** `createAdminService(api)`, `createModulesService(api)`, `createTeamService(api)`, `createBillingService(api)`, `createAuthService(api)` wrap the calls of their domain. Each method returns a typed `Result`, shared in `@jaay/web-kit/result.ts`: `{ ok: true, data }` or `{ ok: false, error }`, where `error` is a contract code (`login_taken`, `too_many_attempts`, ...) or `network` when no answer came. Never a raw HTTP answer.
- **Injected with Vue's `provide` and `inject` on the web.** Each service has a typed `InjectionKey` and a `useXService()` that injects it and throws a clear error when nothing provides it.
- **Roots only wire.** A remote's exposed root (`AdminPage.vue`, `ModulesPage.vue`) receives `api` from the host as a prop, builds its services with `createXService(props.api)` and provides them; it holds no state and makes no call. In the host, a Nuxt plugin builds and provides the services. `RemoteModule.vue` hands `useApi()` and `useRealtime()` to the remotes it mounts.
- **Session renewal stays in `useSession`**, the API client and `stored-session.ts`. Services do not renew tokens.
- **Mobile apps follow the same rule** with injection by hand: a service is passed in a constructor or a parameter, without a library.
- **A guard enforces it.** `tools/guards/views.mjs` fails when a `.vue` file under the web roots calls `.GET(`, `.POST(`, `.PUT(`, `.PATCH(`, `.DELETE(`, `fetch(` or `new WebSocket(`, or imports `api-client`, `openapi-fetch` or `realtime-client`. It runs in the pre-commit hook on staged views and in CI on the whole tree.

## Consequences

- A view test provides a fake service through `global.provide`; a service test uses a fake API client. Neither needs a network.
- Error handling reads contract codes, not HTTP statuses.
- Small bundle costs, measured gzip: the `AdminPage` chunk went from 7,655 B to 7,710 B; the host entry from 31,207 B to 32,635 B, because the services plugin builds the API client at start-up. The host's total is unchanged (`docs/measures.md`).
- The guard allows the wiring on purpose: `RemoteModule.vue` passing the clients as props, and a remote root calling `createXService(props.api)`. It skips whole-line comments only; a call followed by a comment on the same line still fails.

## Alternatives considered

- **Passing services as props down the tree**: every intermediate component would carry props it does not use.
- **Module-level singletons**: one instance for the whole page, so a remote could not get services built on the host's client, and tests would have to reset shared state.
- **Pinia stores**: a state library for what is call wrapping, and one more dependency for the remotes to share.
- **A dependency injection container such as InversifyJS or tsyringe**: decorators and reflection metadata, weight and setup that Vue's `provide` and `inject` already cover.
- **`app.config.globalProperties`**: reachable in `<script setup>` only through `getCurrentInstance()`, and global to the app, so a remote would share the host's instance.
