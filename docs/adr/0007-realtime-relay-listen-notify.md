# 0007 · Realtime relay between instances: Postgres `LISTEN/NOTIFY`

*2026-12-11 · Accepted · foundation, task 7*

## Context

ADR 0003 puts the WebSocket server inside the API. On Vercel, a shop's phones and the request that changes its modules can land on different instances, so a change must reach every instance that holds a client of that shop.

- Neon Realtime (beta) can only be enabled when a database is created; the lab's database already exists.
- `LISTEN/NOTIFY` works on Neon, but only over a direct connection: the pooler does not keep a session open.
- On the Free plan, Neon suspends an idle compute after 5 minutes, and that delay cannot be changed. A connection held open keeps the compute awake and spends compute hours (100 CU-hours a month).

## Decision

- A module change calls `pg_notify('jaay_events', message)` **inside its own transaction**. Postgres delivers the message only if the change commits, and in commit order.
- Each instance opens **one** direct connection (`DATABASE_URL_APP_UNPOOLED`, app role without `BYPASSRLS`) in `LISTEN jaay_events` when its first WebSocket client signs in, and closes it when its last client leaves.
- The message carries the shop's full module state, not a diff. Each instance forwards it only to the clients of that shop; the shop of a client comes from its token (ADR 0003).
- A client signs in with `{ type: 'auth', token }` within 5 s, or is closed with `4401`. The web shop space adds `client: 'web'`, so only phones count as connected phones. It then receives the current state; after a reconnection it has nothing to catch up.
- Presence: each instance writes its client count per shop to `ws_presence` on every connection change and every 30 s. A shop's connected phones are the rows seen in the last 60 s.

## Consequences

- An activation for shop A reaches A's phones on any instance and never B's: tested with two API instances on one database.
- While at least one phone is connected, one direct connection per active instance stays open and the compute stays awake. With no client, the compute can suspend.
- `NOTIFY` payloads are limited to 8,000 bytes. A full state of three modules is far below; a much larger catalog would need to send only the shop id and let instances read the state.
- A message sent while an instance's `LISTEN` connection is reconnecting is lost for that instance. *Amended 2026-12-13:* once `LISTEN` is back, the instance reads the full state of every shop it has clients for and sends it to them, so a change made during the gap reaches them within about a second of the reconnection.

## Alternatives considered

- **Neon Realtime**: managed, but only available on a database created with it enabled; recreating the database was not worth it for one channel.
- **A hosted pub/sub service**: one more account and secret for a single message type, while Postgres already sees every change in the same transaction.
- **Polling `shop_modules` from each instance**: no extra connection, but a delay of the polling interval and queries that keep the compute awake even with no client.
