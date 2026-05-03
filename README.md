# Pulse

[![CI](https://github.com/USER/pulse/actions/workflows/test.yml/badge.svg)](https://github.com/USER/pulse/actions/workflows/test.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org/)

Pulse is a non-custodial wallet wellness application. It serves a static frontend and an Express API from the same process, stores wallet history in MongoDB, and generates server-side snapshots across **Ethereum, Optimism, Polygon, Base, Arbitrum, and zkSync Era**. Pro subscribers get Claude-generated monthly narratives, real-time approval alerts, multi-wallet tracking, and longer history.

## Highlights

- **Dynamic approval audit** — discovers ERC-20 + NFT (`setApprovalForAll`) approvals from on-chain logs, not a curated list
- **Subscription radar** — groups outflows by counterparty + cadence, classifies weekly / monthly / quarterly patterns
- **One-click revoke** — builds and sends the revoke tx in your own wallet; Pulse never signs anything
- **Monthly Pulse score** — four categories: Connections, Activity, Exposure, Consistency
- **Claude-narrated monthly digest** — short, opinionated, plain-English summary of what changed
- **Shareable card + Farcaster Frame** — OG-ready SVG of your monthly snapshot
- **Pro tier via Stripe** — automated monthly emails, real-time alerts, watchlist (multi-wallet), full history

## Run

1. Install dependencies with `npm install`.
2. Vendor frontend deps (ethers + Sentry browser): `npm run vendor:frontend`.
3. Copy `.env.example` to `.env` and fill in what you need.
4. Start the app with `npm start`.
5. Monthly snapshot + email digest cron: `npm run cron:monthly` (schedule externally).
6. Real-time approval alerts cron: `npm run alerts:poll` (schedule every 10–15 min).
7. Subscription reconciliation: `npm run reconcile:subscriptions` (schedule daily).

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

## Contributing

Contributions welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, code style, and PR process. For security issues, see [SECURITY.md](SECURITY.md). All contributors are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

A high-level [RUNBOOK.md](RUNBOOK.md) covers operational playbooks (Stripe failures, alerts runner stopped, key rotation, etc.).

## License

Pulse is licensed under the **GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later)**.

In short: you may use, modify, and redistribute Pulse under the terms of that license. **If you run a modified version of Pulse as a network service, you must release your modifications under the same license.** This is intentional — Pulse is open-source software, not a freebie for hosting providers.

The full license text will be in `LICENSE` once added. Until then, see <https://www.gnu.org/licenses/agpl-3.0.en.html>.

## Notes

- Approvals are discovered dynamically from `Approval` logs where the wallet is the owner, then the current `allowance` is read per (token, spender). If the RPC rejects wide log queries, the engine falls back to a curated spender scan.
- Recurring outflows are grouped by counterparty address, block timestamps are resolved, and intervals are classified as weekly / biweekly / monthly / quarterly when the coefficient of variation is low.
- `/api/wallet/:id/snapshots/:month/card.svg` is a public OG-style share card (SVG) and is rate-limited.
- The Stripe webhook is mounted before the JSON body parser because signature verification requires the raw body.
