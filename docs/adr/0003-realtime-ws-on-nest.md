# 0003 · Realtime: `ws` on Nest's HTTP server, SSE as fallback

*2026-12-11 · Accepted · spike 2 · relay chosen in [0007](0007-realtime-relay-listen-notify.md)*

## Context

The flagship demo pushes a module activation to a shop's apps, with no refresh. The API runs NestJS on `@nestjs/platform-node`, hosted on Vercel, which accepts WebSockets but closes a connection at a function's maximum duration (300 s on Hobby) and may spread connections across instances.

## Decision

- **Vercel entry**: `api/server.ts` starts Nest with `app.init()` and exports `app.getHttpServer()`. Locally, `app.listen()`.
- **WebSocket**: a Nest service attaches a `ws` server to Nest's HTTP server (`{ server, path: '/ws' }`). The rest of the API publishes through that service.
- **Shop isolation**: a connection is authenticated when it opens (same token as the API) and only receives its own shop's messages. The shop comes from the token, never from a parameter sent by the app.
- **Fallback**: Server-Sent Events (`@Sse()`), checked on Vercel.
- **Several instances**: activations go through a relay shared by instances, chosen in the foundation plan. Candidates: Postgres `LISTEN/NOTIFY` on Neon, or Neon Realtime.

## Consequences

- Checked on Vercel: `GET /health`, the welcome message, a server-pushed message and a message triggered by another request all arrive, three runs out of three.
- The flagship demo checks it: an activation for shop A never reaches an app of shop B (automated test in the foundation).
- Apps must reconnect (closed after 300 s) and re-read module state on reconnect, so nothing is missed.
- `LISTEN/NOTIFY` needs a direct connection, without the pooler (`DATABASE_URL_UNPOOLED`).
- Nest libraries that assume Express or Fastify must be checked one by one; the testing module must receive `new NodeAdapter()`.

## Alternatives considered

- **Nest WebSocket gateways (`@nestjs/platform-ws`, `WsAdapter`)**: the upgrade request arrives as a plain `GET` and Nest answers 404 on Vercel, because the adapter handles upgrades itself (`noServer`).
- **Nest's zero-config start on Vercel** (`app.listen()`): HTTP and SSE work, WebSocket does not.
- **SSE only**: simpler, kept as the fallback; WebSocket stays the main choice for a two-way channel.
