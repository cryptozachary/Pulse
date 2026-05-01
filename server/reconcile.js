// Subscription reconciliation. For every wallet with a Stripe customer
// id on record, fetch the live subscription state from Stripe and update
// the local wallet doc if it disagrees. Catches the case where a webhook
// failed irrecoverably and a paying user is stuck on Free.
//
// Run on a schedule (e.g. once a day):
//   npm run reconcile:subscriptions

const defaultConfig = require('./config');
const defaultStorage = require('./storage');
const { createBillingService } = require('./billing');
const { createLogger } = require('./logger');
const { withSingletonLock } = require('./jobs');

function createReconciler(deps = {}) {
  const config = deps.config || defaultConfig;
  const storage = deps.storage || defaultStorage;
  const logger = deps.logger || createLogger();
  const billing = deps.billing || createBillingService({ config, storage, logger });

  const stripeConfig = config.stripe || {};
  const stripeClient = (() => {
    if (deps.stripeClient) return deps.stripeClient;
    if (!stripeConfig.secretKey) return null;
    try {
      const Stripe = require('stripe');
      const Ctor = Stripe.default || Stripe;
      return new Ctor(stripeConfig.secretKey, { apiVersion: '2024-06-20' });
    } catch (err) {
      logger.warn('reconcile: Stripe SDK unavailable', { error: err.message });
      return null;
    }
  })();

  return async function reconcile(db) {
    if (!stripeClient) {
      logger.info('reconcile skipped', { reason: 'Stripe not configured' });
      return { reconciled: 0, mismatches: 0 };
    }

    const wallets = await db
      .collection('wallets')
      .find({ stripeCustomerId: { $ne: null } })
      .toArray();

    let mismatches = 0;
    let reconciled = 0;
    let errors = 0;

    for (const wallet of wallets) {
      try {
        const subs = await stripeClient.subscriptions.list({
          customer: wallet.stripeCustomerId,
          limit: 5,
          status: 'all'
        });
        // Pick the most recent non-canceled subscription if any.
        const active = subs.data
          .filter((s) => s.status !== 'canceled' && s.status !== 'incomplete_expired')
          .sort((a, b) => b.created - a.created)[0];

        const liveStatus = active ? active.status : 'canceled';
        const liveSubId = active ? active.id : null;
        const liveEnd = active && active.current_period_end
          ? new Date(active.current_period_end * 1000)
          : null;

        const localStatus = wallet.subscriptionStatus || null;
        const localSubId = wallet.stripeSubscriptionId || null;
        const drift =
          localStatus !== liveStatus ||
          localSubId !== liveSubId ||
          (wallet.subscriptionCurrentPeriodEnd
            ? wallet.subscriptionCurrentPeriodEnd.toISOString()
            : null) !== (liveEnd ? liveEnd.toISOString() : null);

        if (drift) {
          mismatches += 1;
          await storage.updateSubscription(wallet.walletId, {
            status: liveStatus,
            subscriptionId: liveSubId,
            customerId: wallet.stripeCustomerId,
            currentPeriodEnd: liveEnd
          });
          reconciled += 1;
          logger.info('reconcile: wallet updated', {
            wallet: wallet.walletId,
            from: localStatus,
            to: liveStatus
          });
        }
      } catch (err) {
        errors += 1;
        logger.warn('reconcile: wallet failed', {
          wallet: wallet.walletId,
          error: err.message
        });
      }
    }

    logger.info('reconcile done', {
      checked: wallets.length,
      mismatches,
      reconciled,
      errors
    });
    return { checked: wallets.length, mismatches, reconciled, errors };
  };
}

const reconcile = createReconciler();

if (require.main === module) {
  const { initDb, closeDb } = require('./db');
  const logger = createLogger();
  initDb()
    .then(async (db) => {
      const result = await withSingletonLock(
        db,
        { name: 'reconcile:subscriptions', ttlMs: 15 * 60 * 1000, logger },
        () => reconcile(db)
      );
      if (result.skipped) logger.info('reconcile skipped', { reason: 'lock held' });
    })
    .catch((err) => {
      logger.error('reconcile crashed', { error: err.message });
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb();
      process.exit(process.exitCode || 0);
    });
}

module.exports = { createReconciler, reconcile };
