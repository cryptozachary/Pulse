# Contributing to Pulse

Thanks for your interest. This doc covers how to set up a local dev environment, run the test suite, and submit a change.

## Quick start

Requirements:
- **Node.js 20+** (the only supported runtime — see `engines` in `package.json`)
- **MongoDB** — local install, Docker, or a free Atlas cluster
- A wallet (MetaMask or similar) for end-to-end testing

Setup:

```bash
git clone https://github.com/USER/pulse.git
cd pulse
npm install
cp .env.example .env   # then edit .env with your values
npm run vendor:frontend  # downloads ethers + Sentry to public/vendor/
npm start
```

Open `http://localhost:4000`.

## Environment variables

The minimum to run locally:

```
PORT=4000
BASE_URL=http://localhost:4000
MONGO_URI=mongodb://localhost:27017/pulse
ETHEREUM_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_KEY
```

See [README.md](README.md) for the full list. Stripe and Anthropic are optional — without them the app falls back to allowlist-only Pro and heuristic narratives, respectively.

## Running tests

```bash
npm test
```

22 tests cover auth, billing, the engine, alerts, narrative fallback, watchlist CRUD, deletion, and the Sentry PII scrubber. Two are real-Mongo end-to-end tests via `mongodb-memory-server` (an optional dep — they skip silently if not installed).

CI runs the same suite plus `npm audit --omit=dev --audit-level=high` on every PR.

## Code style

- **No formatter wars.** Match the surrounding code. The existing style is roughly:
  - 2-space indent
  - Single quotes
  - Semicolons
  - CommonJS for server, native ESM for the browser
- **Comments explain *why*, not *what*.** Don't comment what good identifiers already say.
- **Keep changes scoped.** A bug fix that touches 12 files because "while I was there" is a hard review.
- **Add a test for any behavior change.** The test harness in `test/server.test.js` shows the pattern.

## Architecture in 60 seconds

- `server/app.js` — Express app, routes, middleware
- `server/pulseEngine.js` — chain-specific approval discovery, cadence detection, scoring
- `server/storage.js` — Mongo I/O for wallets, snapshots, sessions, audit log
- `server/auth.js` — SIWE wallet challenge + magic-link email verification
- `server/billing.js` — Stripe Checkout + portal + webhook handling (idempotent)
- `server/alerts.js` — real-time approval alert poller (cron-driven)
- `server/cron.js` — monthly snapshot + email digest runner
- `server/narrative.js` — Claude-generated monthly summaries with heuristic fallback
- `server/observability.js` — optional Sentry integration with PII scrubbing
- `server/jobs.js` — singleton lock pattern for cron and alerts workers
- `server/migrations/` — DB migration runner (forward-only, ledgered)
- `public/` — bundleless ESM frontend; `app.js`, `index.html`, `style.css`
- `RUNBOOK.md` — incident playbooks and on-call quick reference

## Submitting a change

1. **Open an issue first** for anything non-trivial. A 5-line bug fix can go straight to PR; a new feature should start as a discussion so we don't both build the wrong thing.
2. Fork, branch, code, test.
3. Open a PR against `main`. The PR template will prompt you for a summary, motivation, test plan, and screenshots if UI.
4. CI must be green before review (tests + npm audit).
5. Squash-merge is the default; keep your PR focused enough that a single commit message captures it.

## What we're looking for

**Welcome:** bug fixes, new chain integrations (the pattern is in `pulseEngine.js#CHAINS`), better approval discovery heuristics, accessibility improvements, test coverage, doc fixes, translations.

**Probably not yet:** large architectural rewrites, swapping core deps (Express, MongoDB, ethers), opinionated UI redesigns. Discuss first.

## Reporting security issues

**Don't open a public issue.** See [SECURITY.md](SECURITY.md) for the disclosure process.

## License

By contributing you agree that your contributions will be licensed under the project's license (AGPL-3.0-or-later).
