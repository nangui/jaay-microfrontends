# 0008 · Payments: a monthly Polar subscription per paid module

*2026-12-11 · Accepted · foundation, task 8 · amended 2026-12-13: webhook checks*

## Context

The Crédit client module is paid; the others are included. The lab must show a payment that really works, in Polar's sandbox, and the module must turn on by itself once paid. Prices are thought in FCFA; Polar charges in its own currencies.

## Decision

- **Monthly subscription.** Each paid module is a Polar product with a monthly fixed price. The shop is Polar's external customer (`external_customer_id` = shop id); the checkout carries `{ shopId, moduleKey }` in its metadata, which Polar copies to the subscription.
- **Two amounts.** The shop sees `5 000 FCFA / mois`; under the buy button, the amount Polar actually charges (read from the product's price, cached 10 minutes). Neither is converted at runtime.
- **Access follows two events.** `subscription.active` turns the module on, `subscription.revoked` turns it off. `subscription.canceled` changes nothing: access lasts until the end of the paid period, then Polar sends `revoked`.
- **Webhook checks.** The raw body is verified with the SDK's `validateEvent` (Standard Webhooks signature, 5-minute tolerance). Bad signature → 403; unknown event type → 202 and ignored; unreadable body → 400. *Amended 2026-12-13:* the metadata is only what our checkout set, so Polar's own fields must agree with it. `subscription.active` acts only if its product is the module's Polar product and its customer's `external_id` is the shop. `subscription.revoked` checks the customer only: turning a module off is the safe direction, and a plan change keeps the metadata while the product changes.
- **Duplicates and order.** A `webhook-id` already processed is ignored. It is recorded in the same transaction as the module change, so two concurrent deliveries apply once. An event older than the one that set the module's current state (`shop_modules.event_at`) is ignored, so a late `revoked` cannot undo a newer `active`.
- **What is recorded** (amended 2026-12-13). An event refused by the checks, or of a type that changes no access, answers 202 and is not recorded: once the configuration is fixed, Polar's redelivery applies it. An event for a shop that no longer exists is recorded and dropped. Any other error answers 500 and records nothing, so Polar retries.
- **Buying on the web only** (spec § 4). The manager gets the checkout URL from the API; a cashier or the demo account cannot. The billing portal is Polar's customer portal.
- **`POLAR_MODE`**: `sandbox` calls Polar; `fake` sends the buyer straight to the success URL and serves tests and the E2E run. The module still turns on only through a signed webhook. With no mode set, checkout fails instead of skipping payment.

## Consequences

- The activation reaches phones through the same path as an admin switch (ADR 0007): one change, one realtime message.
- The webhook must return 2xx within 10 seconds; it does one indexed read and one short transaction.
- If a change fails mid-way, the `webhook-id` is not recorded and Polar's retry applies it.
- Sandbox values (`POLAR_ACCESS_TOKEN` with `checkouts:write` and `customer_sessions:write`, `POLAR_WEBHOOK_SECRET`, `POLAR_PRODUCT_CREDIT_ID`) live in `.env.local` and on Vercel only.

## Alternatives considered

- **One-time payment per module**: simpler, but a shop would keep a paid module forever; a monthly subscription matches how such a module is sold.
- **Activating on the checkout success redirect**: the redirect is not proof of payment and can be replayed; only the signed webhook turns the module on.
- **Converting FCFA at runtime**: the charged amount is whatever Polar's product says, so the page shows that number instead of an estimate.
