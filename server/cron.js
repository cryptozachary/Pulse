const defaultStorage = require('./storage');
const defaultEmail = require('./email');
const defaultConfig = require('./config');
const { createEntitlementService } = require('./entitlements');
const { createPulseEngine } = require('./pulseEngine');
const { createNarrativeService } = require('./narrative');
const { createLogger } = require('./logger');

function createMonthlyRunner(deps = {}) {
  const storage = deps.storage || defaultStorage;
  const email = deps.email || defaultEmail;
  const config = deps.config || defaultConfig;
  const entitlements = deps.entitlements || createEntitlementService({ proWallets: config.entitlements.proWallets });
  const pulseEngine = deps.pulseEngine || createPulseEngine({ rpcUrls: config.rpcUrls });
  const narrativeService = deps.narrative || createNarrativeService({ config });
  const logger = deps.logger || createLogger();

  return async function runMonthly(db) {
    const reminderMonth = new Date().toISOString().slice(0, 7);
    const walletDocs = await db.collection('wallets').find({}).toArray();
    logger.info('cron monthly start', { wallets: walletDocs.length, month: reminderMonth });
    let snapshotsCreated = 0;
    let emailsSent = 0;
    let failures = 0;
    for (const wallet of walletDocs) {
      const plan = entitlements.getPlan(wallet.walletId, wallet);
      if (wallet.plan !== plan) {
        await storage.updatePlan(wallet.walletId, plan);
      }

      if ((wallet.settings || {}).snapshotFrequency === 'manual') continue;
      if (!wallet.email || !(wallet.settings || {}).emailEnabled) continue;

      const preferredChainId = (wallet.settings || {}).preferredChainId;
      const recent = await storage.listSnapshots(wallet.walletId, 1);
      const last = recent[0];
      if (last && Date.now() - new Date(last.timestamp).getTime() < 1000 * 60 * 60 * 24 * 28) continue;

      if (!preferredChainId) {
        if (wallet.lastReminderMonth !== reminderMonth) {
          await email.sendEmail(
            wallet.email,
            'Run your monthly Pulse snapshot',
            `Connect your wallet in Pulse to choose a preferred chain, then run a fresh snapshot.\n${config.baseUrl}/`
          );
          emailsSent += 1;
          await storage.markReminderSent(wallet.walletId, reminderMonth);
        }
        continue;
      }

      try {
        const snapshot = await pulseEngine.createSnapshot({
          walletId: wallet.walletId,
          chainId: preferredChainId,
          previous: last || null,
          trigger: 'cron'
        });
        const narrative = await narrativeService.generate({ snapshot, previous: last || null });
        const stored = await storage.storeSnapshot(wallet.walletId, {
          ...snapshot,
          narrative: narrative.text,
          narrativeSource: narrative.source,
          narrativeModel: narrative.model || null,
          month: snapshot.timestamp.slice(0, 7)
        });
        snapshotsCreated += 1;
        const body = [
          `Pulse: ${stored.overall}`,
          `Chain: ${stored.networkName}`,
          '',
          narrative.text,
          '',
          `View Pulse: ${config.baseUrl}/`
        ].join('\n');
        await email.sendEmail(wallet.email, 'Your monthly Pulse check-in', body);
        emailsSent += 1;
      } catch (err) {
        failures += 1;
        logger.warn('cron snapshot failed', {
          wallet: wallet.walletId,
          chain: preferredChainId,
          error: err.message
        });
        if (wallet.lastReminderMonth === reminderMonth) continue;
        await email.sendEmail(
          wallet.email,
          'Run your monthly Pulse snapshot',
          `Pulse could not refresh automatically this month (${err.message}). Open Pulse and run a snapshot from your wallet.\n${config.baseUrl}/`
        );
        emailsSent += 1;
        await storage.markReminderSent(wallet.walletId, reminderMonth);
      }
    }
    logger.info('cron monthly done', {
      snapshots: snapshotsCreated,
      emails: emailsSent,
      failures
    });
  };
}

const runMonthly = createMonthlyRunner();

if (require.main === module) {
  const { initDb, closeDb } = require('./db');
  const { withSingletonLock } = require('./jobs');
  const { createLogger } = require('./logger');
  const logger = createLogger();
  initDb()
    .then(async (db) => {
      const result = await withSingletonLock(
        db,
        { name: 'cron:monthly', ttlMs: 30 * 60 * 1000, logger },
        () => runMonthly(db)
      );
      if (result.skipped) logger.info('cron monthly skipped', { reason: 'lock held' });
    })
    .catch((err) => {
      logger.error('cron monthly crashed', { error: err.message });
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb();
      process.exit(process.exitCode || 0);
    });
}

module.exports = { createMonthlyRunner, runMonthly };
