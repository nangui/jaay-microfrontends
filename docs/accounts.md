# Accounts and regions

The lab's external services, their region and what is set up there. No secrets here: real values live only in `.env.local` (ignored by git), variable names in `.env.example`.

| Service | Region | Plan | Set up | Variables |
|---|---|---|---|---|
| GitHub | - | free | public repo `nangui/jaay-microfrontends`, guards CI | - |
| Vercel | functions in Frankfurt (`fra1`) | Hobby | projects created with each app | - |
| Neon | Frankfurt (`aws-eu-central-1`) | Free, through the Vercel integration | database `jaay-db`, Postgres 18, encrypted connections required | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| Sentry | EU (`de.sentry.io`) | free | organization `nangui`, project `jaay-api` (NestJS) | `SENTRY_DSN` |
| Polar | - | sandbox | test organization `nangui`, token with `products:read`, `checkouts:write`, `customer_sessions:write`; webhook to `jaay-api` | `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET` |
| Firebase | - | Spark (free) | project `jaay-454c1`, Cloud Messaging (FCM) only, no Analytics or Gemini | `FCM_SERVICE_ACCOUNT_JSON` |

## Checks on 2026-12-11

- **Neon**: `select version()` answers on both connections (pooled and unpooled); the hosts are in `eu-central-1`.
- **Sentry**: a test event sent from the machine reaches `jaay-api`.
- **Polar**: `GET https://sandbox-api.polar.sh/v1/products/` returns 200 with the token.

## Worth knowing

- **Vercel Hobby** allows a single region for functions. By default Vercel runs them in Washington (`iad1`): each project sets `"regions": ["fra1"]` in its `vercel.json`.
- **The first deployment** of a new Vercel project goes to production, with a public `.vercel.app` address.
- **Neon**: the owner role's `DATABASE_URL_UNPOOLED` runs migrations, from the machine only. The API connects as `jaay_app` (`DATABASE_URL_APP*`); the Neon integration is not linked to its Vercel project (`docs/deploy.md`).
- **Sentry**: one project per app (the API first, then each mobile app and the back office). The SDK and a real error test come with the API.
- **Firebase**: nothing to collect yet. The app config files (`google-services.json`, `GoogleService-Info.plist`) come with each mobile app; the API service account (`FCM_SERVICE_ACCOUNT_JSON`) when the API sends notifications.
- **Polar**: sandbox tokens don't work in production, and the other way round. Token scopes and the webhook: `docs/deploy.md`.

## Guards CI

`.github/workflows/guards.yml`, on every push and every PR:

1. guard tests (`node --test 'tools/guards/*.test.mjs'`);
2. secrets and size on every pushed commit (`tools/guards/ci.mjs`, a `Large-Commit-Reason:` line is accepted);
3. gitleaks 8.30.1 over the whole history, its binary checked against its SHA-256.

Commits from before the guards (up to `175d1dc`) only go through gitleaks.
