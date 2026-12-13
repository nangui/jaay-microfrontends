# AGENTS.md

Public lab: one small multi-tenant shop SaaS (stock, till, customer credit) built as micro-frontends in three standalone mobile stacks (React Native, Flutter, KMP + Compose) plus a Nuxt back-office and a NestJS API, in 21 days.

## Read first

- Design (source of truth): `docs/superpowers/specs/2026-12-10-mobile-microfrontend-lab-design.md`
- Harness organisation: `docs/superpowers/specs/2026-12-10-organisation-harness.md`
- Current plan: `docs/superpowers/plans/2026-12-13-mobile-j12-j20.md`

## Current state

Foundation deployed on 2026-12-12: API, web host and both remotes on Vercel, Neon Postgres, Polar sandbox (`docs/deploy.md`). Architecture and security reviews of 2026-12-12 fixed and merged on 2026-12-13. Next: the mobile plan (J12 to J20). Work goes one task per commit on the `socle` branch, merged to `main` by the owner. Throwaway spikes stay under `spikes/`.

## Commands

- Install git hooks once per clone: `node tools/guards/install.mjs`
- Local Postgres for the API tests: `docker compose --env-file .env.local up -d` (port 5433)
- Tests of one app: `pnpm --filter ./apps/<app> test`; typecheck a web app: `pnpm --filter ./apps/<app> typecheck`, the API: `pnpm --filter ./apps/api exec tsc --noEmit`
- Contract: `pnpm test:contract`; regenerate its types: `pnpm --filter @jaay/contract generate`
- Guards: `pnpm test:guards`
- Web end-to-end: `pnpm build:web`, then `pnpm test:e2e:web`
- Database migration after a schema change: `pnpm --filter ./apps/api exec drizzle-kit generate --name <what>`

## Absolute rules

1. **One plan task = one small, reviewable change = one commit, then stop and ask the owner to review.** Never chain tasks.
2. **Max 400 changed lines per commit**, excluding lockfiles and generated code (`tools/guards/generated-paths.txt`). A justified exception needs a `Large-Commit-Reason: <why>` line in the commit message.
3. **No secrets in the repo.** Real values go only in `.env.local` (git-ignored). Variable names go in `.env.example`.
4. **No agent attribution** in commits or PR descriptions: no `Co-Authored-By` for an AI, no "Generated with …" line.
5. **Languages:** harness files (this file, `CLAUDE.md`, agents, hooks, guards, skills, evals) are in English. Public docs (README, `docs/accounts.md`, ADRs, spike results) are in English too. Articles are written in English first, then translated to French (`<name>.en.md`, `<name>.fr.md`). The design spec, plans and mockups stay in French.
6. **Only document what is used.** Do not write about rejected or unused technologies.
7. **Verify tools and APIs against official docs** before using a command, flag or library API.
8. Anything leaving this machine (push, deploy, account, public repo, external service) needs the owner's explicit confirmation first.

## Guardrails

Agent hooks (`.claude/settings.json`, `.codex/hooks.json`) give fast feedback only. Real enforcement is the git hooks in `.githooks/` and CI on GitHub. Never bypass them (`--no-verify`, changing `core.hooksPath`, editing guards to pass).

## Public docs style

Plain and concise. Lead with what matters. ADRs: context, decision, consequences, alternatives considered.

## Workflow roles

- **Orchestrator**: plans and delegates; owns the task list.
- **Designer**: challenges UX on mockups and screens; never writes code.
- **Security advisor**: reviews risks (tenant isolation, RLS, payment webhooks, secrets); read-only.
- **Engineer**: implements exactly one plan task with TDD.
- **Web QA**: Playwright on Chromium, Firefox and WebKit; reports in the PR.
- **Mobile QA**: iOS simulator and Android emulator; screenshots; reports in the PR.

The owner reviews and merges. Agents never merge.
