# Architecture decision records

One decision per file: context, decision, consequences, alternatives considered. The framing ADRs rest on the spikes (`spikes/RESULTS.md`).

| No. | Decision | Status |
|---|---|---|
| [0001](0001-repository-structure.md) | One repository, one app per folder under `apps/` | Accepted |
| [0002](0002-web-federation-native-federation.md) | Native Federation for the Nuxt web micro-frontends | Accepted, amended 2026-12-13 |
| [0003](0003-realtime-ws-on-nest.md) | Realtime: `ws` on Nest's HTTP server | Accepted, relay in 0007, amended 2026-12-12 |
| [0004](0004-react-native-repack-mf2.md) | React Native: Re.Pack 5 and Module Federation 2, React Native 0.88 | Accepted |
| [0005](0005-kmp-play-feature-delivery-local.md) | KMP: Play Feature Delivery tested without Google Play | Accepted |
| [0006](0006-regions-europe.md) | Data and compute in Europe (Frankfurt) | Accepted |
| [0007](0007-realtime-relay-listen-notify.md) | Realtime relay between instances: Postgres `LISTEN/NOTIFY` | Accepted |
| [0008](0008-payments-polar-subscription.md) | Payments: a monthly Polar subscription per paid module | Accepted, amended 2026-12-13 |
| [0009](0009-web-remotes-hosting.md) | Web hosting: one Vercel project per app, remotes open to the host only | Accepted |
| [0010](0010-web-session-storage.md) | Web sessions: renewable tokens kept in `localStorage` | Accepted |
| [0011](0011-views-and-injected-services.md) | Views call injected services, never the API | Accepted |
| [0012](0012-mobile-modules-hosting.md) | Mobile modules hosting: one static Vercel project for the React Native remotes | Proposed |
