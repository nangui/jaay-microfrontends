# Deployment

How the foundation runs in production, and the real check done in Polar's sandbox. Hosting choices: ADR 0009. Accounts and regions: `docs/accounts.md`. Variable names: `.env.example`.

## Projects

| Vercel project | Root directory | Serves | Production address |
|---|---|---|---|
| `jaay-api` | `apps/api` | NestJS API, function in `fra1` | `https://jaay-api.vercel.app` |
| `jaay-web` | `apps/web-shell` | Nuxt host, static SPA | `https://jaay-web-eight.vercel.app` (`jaay-web.vercel.app` was taken) |
| `jaay-web-modules` | `apps/web-modules` | shop remote, static | `https://jaay-web-modules.vercel.app` |
| `jaay-web-admin` | `apps/web-admin` | back-office remote, static | `https://jaay-web-admin.vercel.app` |

## Variables

| Project | Variables |
|---|---|
| `jaay-api` | `DATABASE_URL_APP`, `DATABASE_URL_APP_UNPOOLED`, `JWT_SECRET`, `WEB_URL`, `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_MODE=sandbox`, `POLAR_PRODUCT_CREDIT_ID`, `SENTRY_DSN` |
| `jaay-web` | `NUXT_PUBLIC_API_URL`, `NUXT_PUBLIC_REMOTE_MODULES`, `NUXT_PUBLIC_REMOTE_ADMIN` (https, read at build time) |
| remotes | none |

The Neon integration is not linked to `jaay-api`: it would add the owner role's `DATABASE_URL*`, which bypasses Row Level Security. The API refuses to start under a role that can bypass it.

## Database

1. Neon branches: `main` for production, `preview` for previews.
2. Create the `jaay_app` role with SQL in Neon's SQL editor (see `apps/api/drizzle/0001_rls.sql`).
3. Run the migrations with the owner connection, from the machine.
4. Run the seed with admin and demo passwords of at least 12 characters.

_Commands and results: to fill during the deployment._

## Polar

- Webhook endpoint: `<API address>/webhooks/polar`, events `subscription.active`, `subscription.canceled`, `subscription.revoked` (`canceled` is accepted and changes nothing, ADR 0008).
- Token scopes: `checkouts:write`, `customer_sessions:write`. The earlier read-only token is revoked.

## Real check in the sandbox

| Step | Expected | Result | Delay |
|---|---|---|---|
| Subscribe with the test card 4242 4242 4242 4242 | Crédit client turns on in two browsers of the same shop | _to fill_ | _to fill_ |
| Third browser, another shop | nothing changes | _to fill_ | - |
| Cancel in Polar's customer portal | the module stays on | _to fill_ | - |
| Revoke from Polar's dashboard | the module turns off live | _to fill_ | _to fill_ |
