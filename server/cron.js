const defaultStorage = require('./storage');
const defaultEmail = require('./email');
const defaultConfig = require('./config');
const { createEntitlementService } = require('./entitlements');
const { createPulseEngine } = require('./pulseEngine');
const { createNarrativeService } = require('./narrative');

function createMonthlyRunner(deps = {}) {
  const storage = deps.storage || defaultStorage;
  const email = deps.email || defaultEmail;
  const config = deps.config || defaultConfig;
  const entitlements = deps.entitlements || createEntitlementService({ proWallets: config.entitlements.proWallets });
  const pulseEngine = deps.pulseEngine || createPulseEngine({ rpcUrls: config.rpcUrls });
  const narrativeService = deps.narrative || createNarrativeService({ config });

  return async function runMonthly(db) {
    const reminderMonth = new Date().toISOString().slice(0, 7);
    const walletDocs = await db.collection('wallets').find({}).toArray();
    for (const wallet of walletDocs) {
      const plan = entitlements.getPlan(wallet.walletId, wallet);
      if (wallet.plan !== plan) {
        await storage.updatePlan(wallet.walletId, plan);
      }

      if ((wallet.settings || {}).snapshotFrequency === 'manual') continue;
      if (!wallet.email || !(wallet.settings || {}).emailEnabled) continue;

      const preferredChainId = (wallet.settings || {}).preferredChainId;
      const snapshots = await storage.listSnapshots(wallet.walletId, 1);
      const last = snapshots[0];
      if (last && Date.now() - new Date(last.timestamp).getTime() < 1000 * 60 * 60 * 24 * 28) continue;

      if (!preferredChainId) {
        if (wallet.lastReminderMonth !== reminderMonth) {
          await email.sendEmail(
            wallet.email,
            'Run your monthly Pulse snapshot',
            `Connect your wallet in Pulse to choose a preferred chain, then run a fresh snapshot.\n${config.baseUrl}/`
          );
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
        const body = [
          `Pulse: ${stored.overall}`,
          `Chain: ${stored.networkName}`,
          '',
          narrative.text,
          '',
          `View Pulse: ${config.baseUrl}/`
        ].join('\n');
        await email.sendEmail(wallet.email, 'Your monthly Pulse check-in', body);
      } catch (err) {
        if (wallet.lastReminderMonth === reminderMonth) continue;
        await email.sendEmail(
          wallet.email,
          'Run your monthly Pulse snapshot',
          `Pulse could not refresh automatically this month (${err.message}). Open Pulse and run a snapshot from your wallet.\n${config.baseUrl}/`
        );
        await storage.markReminderSent(wallet.walletId, reminderMonth);
      }
    }
  };
}

const runMonthly = createMonthlyRunner();

if (require.main === module) {
  const { initDb } = require('./db');
  initDb().then((db) => runMonthly(db)).then(() => process.exit(0));
}

module.exports = { createMonthlyRunner, runMonthly };
