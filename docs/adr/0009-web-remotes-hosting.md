# 0009 · Web hosting: one Vercel project per app, remotes open to the host only

*2026-12-11 · Accepted 2026-12-12 · foundation, task 14*

## Context

The web side is a Nuxt host (`apps/web-shell`) that loads two Native Federation remotes at runtime (`apps/web-modules`, `apps/web-admin`, ADR 0002), plus the API (`apps/api`). The point of splitting the front end is that each part ships on its own. The host learns the remote URLs at build time (`NUXT_PUBLIC_REMOTE_*`), and the browser fetches each remote's `remoteEntry.json` and modules from another origin, so the remotes must send CORS headers.

## Decision

- **Four Vercel projects, one per app**: `jaay-api`, `jaay-web`, `jaay-web-modules`, `jaay-web-admin`. Each one's root directory is its app folder.
- **Remotes are static sites.** Each remote's `vercel.json` builds with `pnpm build` and serves `dist/`.
- **CORS limited to the host.** Every remote response carries `Access-Control-Allow-Origin: https://jaay-web-eight.vercel.app`, the production host. The API does the same through `WEB_URL`.
- **Caching.** `remoteEntry.json` and `importmap.json` are revalidated on every load, so a new remote deployment reaches the next page load. The module files have hashed names and are cached for a year.
- **Production is the only environment wired end to end.** A preview of the host would have another origin, which the remotes and the API refuse. Changes are checked in CI first: unit tests, then the three journeys on Chromium, Firefox and WebKit against local servers.

## Consequences

- A remote can be redeployed without rebuilding the host, as long as its exposed names do not change. Renaming an exposed module needs the host and the remote to ship together.
- The host's production address is written in two remote files and one API variable. Changing it means changing all three.
- A Vercel preview of the host loads, but cannot use the remotes or the API.
- Vercel builds every project on each push to `main`: skipping unaffected projects is not set up.

## Alternatives considered

- **One Vercel project for the whole web side**: simpler, but every change would ship the host and both remotes together. That removes the reason for splitting the front end.
- **`Access-Control-Allow-Origin: *` on the remotes**: it would let host previews work. Remotes are public files without cookies, so the risk is low, but any site could then run the lab's modules. The lab keeps one allowed origin.
- **Previews of the host wired to the production remotes and API**: the API's CORS and the remotes' headers would have to list preview origins. Vercel's `vercel.json` headers set fixed values (copying the request's origin is not documented), so each preview origin would have to be listed by hand.
