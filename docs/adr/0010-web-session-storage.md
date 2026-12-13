# 0010 · Web sessions: renewable tokens kept in localStorage

*2026-12-13 · Accepted · mobile plan, task 2*

## Context

A signed-in user holds two tokens. The access token is a JWT that lives 15 minutes and goes in the `Authorization` header of every API call and in the first WebSocket message. The refresh token is opaque, stored by the API as a SHA-256 hash only, and traded at `POST /auth/refresh` for a new pair.

The best place for a refresh token in a browser is an `HttpOnly` cookie: page scripts cannot read it. That works only if the cookie is first-party. The web host (`jaay-web-eight.vercel.app`) and the API (`jaay-api.vercel.app`) are different sites: `vercel.app` is on the Public Suffix List, so each subdomain is its own site. An API cookie would be third-party for the host page, and Safari blocks third-party cookies.

## Decision

- **Access token: 15 minutes.** The web renews it once on `401 token_expired`, with one refresh shared by every waiting request and by the tabs (Web Locks).
- **Refresh token: rotated on every use, with reuse detection.** A refresh token sent a second time revokes its whole family (every token rotated from the same sign-in).
- **Absolute cap: 30 days.** A family ends 30 days after sign-in, however often it rotates. Logout revokes the family.
- **The web keeps both tokens in `localStorage`.** Only a `401` from the refresh ends the session; a network error or a server error keeps it for a later try.

## Consequences

- A script injected into the host page (XSS) could read the refresh token. The Content-Security-Policy still allows inline scripts and the remote origins, so it does not rule this out.
- Reuse detection limits a theft: once the real user refreshes after the thief, or the thief after the user, the family is revoked and both are signed out.
- The cap bounds a stolen session to 30 days after sign-in, even if the thief keeps rotating.
- An access token stays valid up to 15 minutes after logout or revocation, and an open WebSocket stays open until its token expires: the API does not check revocation on each call.
- Revisit when the host and the API share one custom domain: the refresh token can then move to an `HttpOnly`, `SameSite` cookie.

## Alternatives considered

- **`HttpOnly` cookie on the API's host**: the better protection against XSS, but third-party for the host page under `vercel.app`, so Safari drops it. It needs one custom domain for both.
