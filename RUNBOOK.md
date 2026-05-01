# Pulse Runbook

Operational playbooks for the most likely incidents. Keep entries short and concrete — when you're paged at 2am you want commands, not prose.

---

## On-call quick reference

| Symptom | Most-likely cause | First action |
|---|---|---|
| `/health` returns 503 | Mongo unreachable | Check Mongo Atlas status / connection limit; restart container if persistent |
| Snapshot endpoint 5xx for everyone | RPC provider down or rate-limited | Check Alchemy/Infura status; failover to backup RPC URL |
| Snapshot endpoint 5xx for one wallet | Stale concurrency lock | Wait 30s — in-memory mutex auto-clears; if persistent, restart instance |
| Cron didn't run | Either lock held by another worker (expected) or job script crashed | Check most recent `cron monthly` log line; check `job_locks` collection |
| No alerts being sent | Alerts runner not scheduled, or no Pro wallets with `alertsEnabled` + verified email | Verify scheduler; query `db.wallets.countDocuments({ alertsEnabled: true, plan: 'pro' })` |
| Webhook events failing | Stripe signing-secret mismatch, or Mongo down | Check Stripe Dashboard → Developers → Webhooks → recent deliveries |
| Narrative says "Pulse remained steady" but should say more | Anthropic API down or `ANTHROPIC_API_KEY` missing/invalid | Engine falls back to heuristic — no user-facing outage; verify key |

---

## 1. Claude API is down or returning errors

**Symptoms.** New snapshots have `narrativeSource: "heuristic"` instead of `"claude"`. Logs show `Claude narrative failed, using heuristic`.

**Impact.** None — narrative falls back to heuristic. Users see less compelling text but the snapshot itself succeeds. No data loss, no billing impact.

**Action.**
1. Check [status.anthropic.com](https://status.anthropic.com).
2. If transient, no action needed; next snapshot will get the real narrative.
3. If extended, post a notice on the Pulse status page (if you have one) and consider temporarily setting `ANTHROPIC_API_KEY=` empty so no further wasted requests.

---

## 2. Stripe webhook deliveries failing

**Symptoms.** Stripe Dashboard → Developers → Webhooks shows red retries. Subscriptions don't activate after checkout.

**Impact.** Users who pay don't get Pro access. Refund risk.

**Action.**
1. Open the failing event in Stripe Dashboard, look at the response body and HTTP status.
2. **400 invalid signature** → `STRIPE_WEBHOOK_SECRET` doesn't match the endpoint's secret. Re-copy from Stripe and redeploy.
3. **500** → Check our app logs by `requestId` (Stripe sends `Stripe-Signature` header; we attach a request ID). Likely Mongo issue.
4. **Timeout** → app is overloaded; scale up. Stripe will retry automatically with exponential backoff.
5. To manually replay events after a fix: Stripe Dashboard → Webhooks → endpoint → "Resend". Idempotency dedup means it's safe to replay.

---

## 3. Alerts runner stopped

**Symptoms.** No `alerts:poll` log lines for >30 min. Pro users not getting alerts on new approvals.

**Impact.** Pro feature broken. No data loss; missed approvals will be caught on the next successful run (alerts runner uses `lastAlertCheckBlockByChain` checkpoint, never re-emails the same finding).

**Action.**
1. Check the scheduler (cron, GitHub Actions, etc.) — is the job firing?
2. Check the last log line. If "alerts skipped — lock held" appears repeatedly, a previous run crashed and didn't release the lock; the TTL on `job_locks` is 5 minutes so it auto-recovers, but if you want to force-clear:
   ```
   db.job_locks.deleteOne({ name: 'alerts:poll' })
   ```
3. If the runner errors on RPC: rotate to backup RPC URL.

---

## 4. Cron monthly didn't run

**Symptoms.** Today is the day-of-month you scheduled it for, no `cron monthly start` log.

**Action.**
1. Check the scheduler. If it didn't fire, fix that.
2. If it fired but exited with "cron monthly skipped — lock held": another worker is already running it (expected) or a previous run crashed. Force-clear if needed:
   ```
   db.job_locks.deleteOne({ name: 'cron:monthly' })
   ```
3. To re-run for a specific user only, set their `lastReminderMonth` back and run again:
   ```
   db.wallets.updateOne({ walletId: '0x...' }, { $unset: { lastReminderMonth: 1 } })
   npm run cron:monthly
   ```

---

## 5. Mongo down or unreachable

**Symptoms.** `/health` returns 503 with `db: "unreachable"`. App returns 500 on every DB-touching route.

**Action.**
1. Check Mongo Atlas status / connection count / IP allowlist.
2. The Node Mongo driver auto-reconnects when Mongo comes back. The container itself does NOT restart on persistent Mongo failure unless your platform's healthcheck is wired (the Dockerfile's `HEALTHCHECK` will mark the container unhealthy after 3 failures).
3. If Atlas → check "M0/M2 cluster" connection limits; you may have hit them.

---

## 6. RPC provider down or rate-limited

**Symptoms.** `/api/wallet/:id/snapshots/run` returns 400 with `RPC not configured for chain X` or generic ethers errors. Logs show `getLogs` failures.

**Action.**
1. Check Alchemy/Infura status pages.
2. Swap to a backup URL by updating the env var (e.g. `ETHEREUM_RPC_URL`) and redeploying.
3. The engine has fallbacks: if `Approval`-log discovery fails, it falls back to the curated spender scan. If that also fails, the snapshot fails.
4. Note: Arbitrum has very dense blocks (0.25s) — be careful which RPC tier you pay for. The default `transferBlocks` per chain assumes a generous tier.

---

## 7. Sentry showing wallet addresses or emails

**Symptoms.** A teammate sees PII in a Sentry event payload.

**Impact.** Privacy risk.

**Action.**
1. The `beforeSend` filter in `server/observability.js` is supposed to scrub these. If something leaked through, the filter's regex didn't catch it.
2. Patch the `scrubPii` function. Tests for the scrubber live in (TODO: add).
3. Delete the leaked Sentry event manually from the Sentry UI.
4. Rotate the leaked email's magic-link tokens by clearing `db.tokens.deleteMany({ email: 'leaked@example.com' })`.

---

## 8. User wants their data deleted (GDPR / general request)

**Action.**
1. The user can do this themselves: dashboard footer → "Delete my data".
2. If they can't access the dashboard, run server-side:
   ```
   db.wallets.deleteOne({ walletId: '0x...' })
   db.snapshots.deleteMany({ walletId: '0x...' })
   db.sessions.deleteMany({ walletId: '0x...' })
   db.tokens.deleteMany({ walletId: '0x...' })
   ```
3. Confirm via reply within the SLA (typically 30 days for GDPR).
4. Stripe customer record is intentionally not deleted — required for tax/accounting. Document this in the response.

---

## 9. Pro user reports they're being charged but the dashboard still says Free

**Action.**
1. Confirm Stripe Dashboard shows an active subscription for their email.
2. Check whether the `checkout.session.completed` webhook arrived: Stripe → Developers → Webhooks → endpoint → recent deliveries.
3. If the webhook arrived but the wallet doc wasn't updated, the `walletId` metadata link is missing. Fix manually:
   ```
   db.wallets.updateOne(
     { walletId: '0x...' },
     { $set: { subscriptionStatus: 'active', stripeCustomerId: 'cus_...', stripeSubscriptionId: 'sub_...' } }
   )
   ```
4. If the webhook never arrived, replay from Stripe Dashboard.

---

## 10. Backup & restore (self-hosted Mongo)

**Atlas users:** continuous backups are enabled by default on M10+ tiers. PITR window is configured per project. Skip this section.

**Self-hosted:** schedule `mongodump` daily and copy the dump off-box.

```bash
# Daily backup (cron'd on the host that has network access to Mongo)
DATE=$(date +%Y%m%d-%H%M)
mongodump \
  --uri="$MONGO_URI" \
  --db=pulse \
  --gzip \
  --archive=/backups/pulse-$DATE.archive.gz

# Ship to S3 (or any object store)
aws s3 cp /backups/pulse-$DATE.archive.gz s3://your-backups/pulse/

# Trim local backups older than 7 days
find /backups -name "pulse-*.archive.gz" -mtime +7 -delete
```

**Restore (full):**

```bash
# DESTRUCTIVE — wipes the target database first.
mongorestore \
  --uri="$MONGO_URI" \
  --gzip \
  --drop \
  --archive=/backups/pulse-20260427-0300.archive.gz
```

**Restore (single collection only — e.g. a corrupted snapshots collection):**

```bash
mongorestore \
  --uri="$MONGO_URI" \
  --gzip \
  --nsInclude="pulse.snapshots" \
  --drop \
  --archive=/backups/pulse-20260427-0300.archive.gz
```

**Verify before declaring success:**

```
db.wallets.countDocuments({})        // matches pre-restore count
db.snapshots.countDocuments({})      // matches pre-restore count
db.processed_events.countDocuments({}) // matches pre-restore count
db.runCommand({ ping: 1 })
```

After a restore, the migration ledger comes with the dump. If you intentionally rolled back to a pre-migration snapshot, expect the boot-time migration runner to re-apply newer migrations.

---

## 11. Suspected key leak

**Action.**
1. **Anthropic** → rotate at console.anthropic.com → API Keys. Update `ANTHROPIC_API_KEY` in production env. Old key stops working immediately.
2. **Stripe** → rotate secret key in Stripe Dashboard → Developers → API keys. Update `STRIPE_SECRET_KEY`. Webhook signing secret is independent — only rotate if you suspect that specifically.
3. **Mongo** → rotate the connection string user password in Atlas → Database Access. Update `MONGO_URI`. All running connections drop.
4. **Session cookie compromise** → call `POST /auth/logout-all` for the affected wallet. All their devices get signed out.
