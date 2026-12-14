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
4. Run the seed as `jaay_app`, with `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` and `SEED_MANAGER_PASSWORD` of at least 12 characters:
   ```sh
   pnpm build && pnpm seed
   ```

`SEED_MANAGER_PASSWORD` is the password of `gerant.ndiaye@jaay.example`, the manager of the demo shop Boutique Ndiaye, for demos in the mobile apps. Unlike `demo@jaay.example`, which reads the back office and cannot change anything, this account signs in to the shop's own data and writes to it: sales, stock, customers and credit. What it writes shows in the back office, also to the demo account. The seed stops if the login belongs to another role or shop.

Node reads `.env.local` and cuts an unquoted value at `#`. Put a value that contains `#` in single quotes, or the seed sees a shorter password and refuses it.

Result on 2026-12-12: 4 migrations applied, RLS forced on `shops`, `users`, `sales`, `shop_modules` and `ws_presence`. The seed wrote 3 shops, 120,000 sales and the two platform accounts. As `jaay_app`, without a shop in context, every shop table returns 0 rows; with one shop set, 1 shop and its 40,000 sales.

Later migrations go to `main` with the same command, before the merge that needs them: `0004` (drops `shop_modules.polar_subscription_id`) and `0005` (the `auth_attempts` table that limits login and signup attempts). On 2026-12-13, `main` has 6 migrations. Then `0006` (sessions), and `0007` and `0008` (the catalog's `products` table with forced RLS, `shops.time_zone`), followed by the seed, which gives each demo shop ten products: 9 migrations. Then `0009` and `0010` (till: `sale_items` with forced RLS, and `payment`, `customer_id`, `idempotency_key` on `sales`): 11 migrations. Then `0011` to `0013` (credit: `customers` and `credit_entries` with forced RLS, `created_by` on sales and entries), followed by the seed, which gives Boutique Ndiaye two customers: 14 migrations.

### Reset the demo ledger

The seed gives Boutique Ndiaye its customers only when it has none. Since 2026-12-13 they owe 17,500 FCFA, as before the demo's sale: Fatou Diop 12,500; Moussa Sarr 10,000 bought, 5,000 repaid. A database seeded earlier keeps the old ledger (Moussa Sarr also owes the demo's 8,550). To reset it on `main`, the owner does, after the merge:

1. In Neon's SQL editor, on `main`, as the owner role, delete the shop's customers; their entries go with them:
   ```sql
   BEGIN;
   SET LOCAL app.platform = 'on';
   DELETE FROM customers WHERE shop_id IN (SELECT id FROM shops WHERE demo AND name = 'Boutique Ndiaye');
   COMMIT;
   ```
   If the delete fails on `sales_customer_fk`, sales were put on credit for the demo shop: run `ROLLBACK` and look at them before going further.
2. Run the seed again as in step 4 of the list above, with the same `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` and `SEED_MANAGER_PASSWORD`: each run sets the seeded accounts' passwords.
3. Check: `SELECT c.name, sum(CASE WHEN e.kind = 'purchase' THEN e.amount_fcfa ELSE -e.amount_fcfa END) FROM customers c JOIN shops s ON s.id = c.shop_id JOIN credit_entries e ON e.customer_id = c.id WHERE s.demo GROUP BY c.name;` gives Fatou Diop 12500 and Moussa Sarr 5000.

### Sales of the day for a demo

The seed dates its sales up to the moment it ran, so a few days later the till's home shows 0 FCFA today and nothing for yesterday. Before a demo or a recording, the owner tops up the demo shops (`shops.demo`) from `apps/api`, as `jaay_app`, with `DATABASE_URL_APP` from `.env.local`:

```sh
pnpm build && pnpm demo:sales
```

It prints, per shop, how many sales it added today and yesterday, and nothing else. Each demo shop gets 28 cash sales for yesterday, between 08:00 and 21:00 in the shop's time zone, and 17 for today between 08:00 and now (from midnight before 08:00), never later than now. Each sale has one to three of the shop's products at the catalog price. A run the same day adds nothing, so run it on the day of the demo, after the shop opens if possible: today's 17 sales are spread up to the time of the first run. Existing sales, stock and other shops are left as they are, and apps already open see the new totals when they reload the home: no live update is sent.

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
