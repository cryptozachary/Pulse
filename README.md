# Pulse

Pulse is a wallet health application. It serves a static frontend and an Express API from the same process, stores wallet history in MongoDB, and generates server-side snapshots across Ethereum, Optimism, Polygon, Base, and Arbitrum. Pro subscribers get Claude-generated monthly narratives, deep-dive explanations, and longer history.

## Run

1. Install dependencies with `npm install`.
2. Configure `.env` values (see below) for MongoDB, chain RPC URLs, Stripe, and Anthropic.
3. Start the app with `npm start`.
4. Monthly snapshot+reminder cron: `npm run cron:monthly` (schedule externally).

## Key Environment Variables

Core:
- `PORT`, `BASE_URL`, `APP_ORIGIN`
- `MONGO_URI`

Chains (all optional — only configured chains can run server snapshots):
- `ETHEREUM_RPC_URL`
- `OPTIMISM_RPC_URL`
- `POLYGON_RPC_URL`
- `ZKSYNC_RPC_URL`
- `BASE_RPC_URL`
- `ARBITRUM_RPC_URL`

Email (SMTP, optional — falls back to console mock if unset):
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

Entitlements / billing:
- `PRO_WALLETS` — comma-separated allowlist (always granted Pro)
- `STRIPE_SECRET_KEY` — enables Checkout + customer portal
- `STRIPE_WEBHOOK_SECRET` — required to verify `/webhooks/stripe`
- `STRIPE_PRICE_ID` — recurring price used for the Pro subscription
- `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` (optional)

Narrative (optional — falls back to a heuristic summary if unset):
- `ANTHROPIC_API_KEY`
- `ANTHROPIC_MODEL` (default `claude-haiku-4-5-20251001`)

## Deploy

A `Dockerfile` is included (multi-stage, Node 20 Alpine, runs as the unprivileged `node` user). To run locally:

```
docker build -t pulse .
docker run --rm -p 4000:4000 --env-file .env pulse
```

The container exposes `/health` and is wired with a Docker `HEALTHCHECK`.

CI runs on every push and pull request via [.github/workflows/test.yml](.github/workflows/test.yml) — installs deps with `npm ci`, runs the test suite, and smoke-loads every server module.

### Production-required env

The app validates configuration at boot and refuses to start on errors:
- In production (`NODE_ENV=production`), `MONGO_URI` is required.
- If any `STRIPE_*` var is set, all of `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` must be set.
- Warnings (non-fatal) are emitted for missing `APP_ORIGIN` and `SENTRY_DSN` in production.

### Optional integrations

- **Sentry** — set `SENTRY_DSN` and install `@sentry/node` to ship server errors. Without it, errors fall back to a structured stderr line.
- **Background jobs** — `npm run cron:monthly` runs the digest. `npm run alerts:poll` runs the approval-alerts polling pass; schedule it every 10–15 minutes.

## Notes

- Approvals are discovered dynamically from `Approval` logs where the wallet is the owner, then the current `allowance` is read per (token, spender). If the RPC rejects wide log queries, the engine falls back to a curated spender scan.
- Recurring outflows are grouped by counterparty address, block timestamps are resolved, and intervals are classified as weekly / biweekly / monthly / quarterly when the coefficient of variation is low.
- `/api/wallet/:id/snapshots/:month/card.svg` is a public OG-style share card (SVG) and is rate-limited.
- The Stripe webhook is mounted before the JSON body parser because signature verification requires the raw body.
