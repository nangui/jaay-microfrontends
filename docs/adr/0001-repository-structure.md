# 0001 · One repository, one app per folder under `apps/`

*2026-12-11 · Accepted*

## Context

The lab has an API, a web front end split into micro-frontends, three standalone mobile apps and a shared OpenAPI contract. Articles and reviews often span several apps at once: activating a module goes through the API, the web and the three apps. The spikes showed that each mobile stack has its own tooling: React Native wants flat dependencies, Flutter has its package manager, KMP lives in Gradle.

## Decision

One public repository, `nangui/jaay-microfrontends`:

```
apps/
  api/              NestJS on platform-node
  web-shell/        Nuxt host (SPA)
  web-<domain>/     one Native Federation remote per domain
  mobile-rn/        React Native host and one project per remote module
  mobile-flutter/   Flutter app, one package per module
  mobile-kmp/       Gradle project: base app, feature modules, shared code
packages/
  contract/         OpenAPI contract, written first
docs/  tools/  evals/
```

- The JavaScript projects of the web and the API (`apps/api`, `apps/web-*`, `packages/contract`) form one pnpm workspace.
- The React Native projects stay **outside** that workspace: each has its own pnpm install with `node-linker=hoisted`, as in the spike. Mixing that setting and React Native's pinned versions with the rest was not tested.
- Flutter and KMP keep their own tools (`pub`, Gradle) in their folder.

## Consequences

- One PR can change the contract and its clients together; CI sees everything.
- The guards (secrets, commit size, gitleaks) cover every app at once.
- CI must run each stack only when its folder changes, or it will be slow.
- Where the web remotes and the React Native module bundles are deployed (one Vercel project per remote, or one static project) is left to the foundation plan.
- Each `apps/mobile-*` folder needs its own local tooling (Xcode, JDK 17, Android SDK, Flutter).

## Alternatives considered

- **One pnpm workspace for all JavaScript, React Native included**: simpler to describe, but the Re.Pack spike only worked with a separate install and `node-linker=hoisted`.
- **One repository per app**: maximum isolation, but the contract and cross-cutting changes scatter, and the flagship demo becomes hard to follow.
