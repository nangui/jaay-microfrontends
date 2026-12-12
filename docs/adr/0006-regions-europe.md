# 0006 · Data and compute in Europe (Frankfurt)

*2026-12-11 · Accepted · task 11*

## Context

The spec asks for the database and the host to be in nearby regions (latency, cold starts). Vercel runs functions in Washington, D.C. when nothing is set, and Hobby allows a single region.

## Decision

- Neon: database `jaay-db` in Frankfurt (`aws-eu-central-1`), through the Vercel integration.
- Vercel: each project with functions sets `"regions": ["fra1"]` in its `vercel.json`.
- Sentry: organization in the EU region (`de.sentry.io`).

## Consequences

- The API and the database are in the same city; queries do not cross the Atlantic.
- Forgetting `regions` in a new Vercel project silently sends its functions back to Washington: check it for every new project.

## Alternatives considered

- **Vercel's default region (`iad1`)**: with the database in Frankfurt, every query would make a transatlantic round trip.
