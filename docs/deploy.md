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

The host's variables are public: create them with the **Config** type, not Secret. Vercel refuses to save a Secret whose name has a public framework prefix, and a Secret cannot be changed to Config later. The remote variables are the full address of each manifest:

```
NUXT_PUBLIC_API_URL=https://jaay-api.vercel.app
NUXT_PUBLIC_REMOTE_MODULES=https://jaay-web-modules.vercel.app/remoteEntry.json
NUXT_PUBLIC_REMOTE_ADMIN=https://jaay-web-admin.vercel.app/remoteEntry.json
```

They are baked into the site: redeploy `jaay-web` after changing one. `WEB_URL` on `jaay-api` is the host's address, `https://jaay-web-eight.vercel.app`.

The Neon integration is not linked to `jaay-api`: it would add the owner role's `DATABASE_URL*`, which bypasses Row Level Security. The API refuses to start under a role that can bypass it.

## Database

1. Neon branches: `main` for production, `preview` for previews.
2. Create the role in Neon's SQL editor, on `main`, never in the console (a console role belongs to `neon_superuser`, which bypasses RLS):
   ```sql
   CREATE ROLE jaay_app WITH LOGIN PASSWORD '...' NOBYPASSRLS;
   ```
3. Run the migrations from `apps/api`, with the owner connection (`DATABASE_URL_UNPOOLED`) from `.env.local`:
   ```sh
   node --env-file=../../.env.local node_modules/drizzle-kit/bin.cjs migrate
   ```
4. Run the seed as `jaay_app`, with `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` of at least 12 characters:
   ```sh
   pnpm build && pnpm seed
   ```

Node reads `.env.local` and cuts an unquoted value at `#`. Put a value that contains `#` in single quotes, or the seed sees a shorter password and refuses it.

Result on 2026-12-12: 4 migrations applied, RLS forced on `shops`, `users`, `sales`, `shop_modules` and `ws_presence`. The seed wrote 3 shops, 120,000 sales and the two platform accounts. As `jaay_app`, without a shop in context, every shop table returns 0 rows; with one shop set, 1 shop and its 40,000 sales.

Later migrations go to `main` with the same command, before the merge that needs them: `0004` (drops `shop_modules.polar_subscription_id`) and `0005` (the `auth_attempts` table that limits login and signup attempts). On 2026-12-13, `main` has 6 migrations. Then `0006` (sessions), and `0007` and `0008` (the catalog's `products` table with forced RLS, `shops.time_zone`), followed by the seed, which gives each demo shop ten products: 9 migrations. Then `0009` and `0010` (till: `sale_items` with forced RLS, and `payment`, `customer_id`, `idempotency_key` on `sales`): 11 migrations. Then `0011` to `0013` (credit: `customers` and `credit_entries` with forced RLS, `created_by` on sales and entries), followed by the seed, which gives Boutique Ndiaye two customers: 14 migrations.

## Polar

- Webhook endpoint: `https://jaay-api.vercel.app/webhooks/polar`, format Raw, API version `2026-10` (the version of `@polar-sh/sdk` the API imports), events `subscription.active`, `subscription.canceled`, `subscription.revoked` (`canceled` is accepted and changes nothing, ADR 0008).
- Token scopes: `products:read` (the API reads the product's price), `checkouts:write`, `customer_sessions:write`.
- To revoke a subscription from the dashboard: Sales, Subscriptions, then cancel it immediately.

## Real check in the sandbox

| Step | Expected | Result | Delay |
|---|---|---|---|
| Subscribe with the test card 4242 4242 4242 4242 | Crédit client turns on in two browsers of the same shop | passed, on in both without a reload | about 1 s from Polar's event to the database |
| Third browser, another shop | nothing changes | passed, no other shop changed | - |
| Cancel in Polar's customer portal | the module stays on | passed, `subscription.canceled` received, nothing changed | - |
| Revoke from Polar's dashboard | the module turns off live | passed, off without a reload | about 1.8 s from Polar's event to the database |

Done on 2026-12-12, in production with Polar's sandbox. Four webhooks arrived, each stored once; revoking immediately sends both `canceled` and `revoked`. The delay from the database to the screen was seen, not measured.
