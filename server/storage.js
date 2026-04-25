const { blankWallet } = require('./model');

function getDb() {
  return require('./db').getDb();
}

function buildSettingsSetOps(updates = {}) {
  const nextSettings = cleanObj(updates);
  const setOps = { updatedAt: new Date() };
  Object.entries(nextSettings).forEach(([key, value]) => {
    setOps[`settings.${key}`] = value;
  });
  return setOps;
}

async function ensureWallet(walletId) {
  const db = getDb();
  const existing = await db.collection('wallets').findOne({ walletId });
  if (existing) return existing;
  const doc = blankWallet(walletId);
  await db.collection('wallets').insertOne(doc);
  return doc;
}

async function getWallet(walletId) {
  const db = getDb();
  const found = await db.collection('wallets').findOne({ walletId });
  return found || (await ensureWallet(walletId));
}

async function updateSettings(walletId, updates) {
  const db = getDb();
  await ensureWallet(walletId);
  const setOps = buildSettingsSetOps(updates);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      { $set: setOps },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.settings || doc;
}

async function updatePlan(walletId, plan) {
  const db = getDb();
  await ensureWallet(walletId);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      { $set: { plan, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.plan;
}

async function setEmail(walletId, email) {
  const db = getDb();
  await ensureWallet(walletId);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      { $set: { email, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.email;
}

async function setPendingEmail(walletId, email) {
  const db = getDb();
  await ensureWallet(walletId);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      {
        $set: {
          emailPending: email,
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.emailPending;
}

async function confirmEmail(walletId, email) {
  const db = getDb();
  await ensureWallet(walletId);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      {
        $set: {
          email,
          emailVerifiedAt: new Date(),
          updatedAt: new Date()
        },
        $unset: {
          emailPending: ''
        }
      },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.email;
}

async function markReminderSent(walletId, reminderMonth) {
  const db = getDb();
  await ensureWallet(walletId);
  const res = await db
    .collection('wallets')
    .findOneAndUpdate(
      { walletId },
      { $set: { lastReminderMonth: reminderMonth, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );
  const doc = res && res.value ? res.value : res;
  return doc.lastReminderMonth;
}

async function updateSubscription(walletId, { status, subscriptionId, customerId, currentPeriodEnd } = {}) {
  const db = getDb();
  await ensureWallet(walletId);
  const setOps = { updatedAt: new Date() };
  if (status !== undefined) setOps.subscriptionStatus = status;
  if (subscriptionId !== undefined) setOps.stripeSubscriptionId = subscriptionId;
  if (customerId !== undefined) setOps.stripeCustomerId = customerId;
  if (currentPeriodEnd !== undefined) setOps.subscriptionCurrentPeriodEnd = currentPeriodEnd;
  const res = await db
    .collection('wallets')
    .findOneAndUpdate({ walletId }, { $set: setOps }, { returnDocument: 'after' });
  return res && res.value ? res.value : res;
}

async function listWatchedWallets(walletId) {
  const wallet = await getWallet(walletId);
  return Array.isArray(wallet.watchlist) ? wallet.watchlist : [];
}

async function addWatchedWallet(walletId, entry) {
  const db = getDb();
  await ensureWallet(walletId);
  const wallet = await getWallet(walletId);
  const current = Array.isArray(wallet.watchlist) ? wallet.watchlist : [];
  if (current.some((w) => w.address.toLowerCase() === entry.address.toLowerCase())) {
    return current;
  }
  const next = [...current, { ...entry, addedAt: new Date() }];
  await db
    .collection('wallets')
    .updateOne({ walletId }, { $set: { watchlist: next, updatedAt: new Date() } });
  return next;
}

async function removeWatchedWallet(walletId, targetAddress) {
  const db = getDb();
  const wallet = await getWallet(walletId);
  const current = Array.isArray(wallet.watchlist) ? wallet.watchlist : [];
  const next = current.filter((w) => w.address.toLowerCase() !== targetAddress.toLowerCase());
  await db
    .collection('wallets')
    .updateOne({ walletId }, { $set: { watchlist: next, updatedAt: new Date() } });
  return next;
}

async function updateAlertState(walletId, { alertsEnabled, lastAlertCheck, lastAlertCheckBlockByChain } = {}) {
  const db = getDb();
  await ensureWallet(walletId);
  const setOps = { updatedAt: new Date() };
  if (alertsEnabled !== undefined) setOps.alertsEnabled = alertsEnabled;
  if (lastAlertCheck !== undefined) setOps.lastAlertCheck = lastAlertCheck;
  if (lastAlertCheckBlockByChain !== undefined) setOps.lastAlertCheckBlockByChain = lastAlertCheckBlockByChain;
  await db.collection('wallets').updateOne({ walletId }, { $set: setOps });
  return setOps;
}

async function findWalletByCustomerId(customerId) {
  if (!customerId) return null;
  const db = getDb();
  const doc = await db.collection('wallets').findOne({ stripeCustomerId: customerId });
  return doc ? doc.walletId : null;
}

async function storeSnapshot(walletId, snapshot) {
  const db = getDb();
  await ensureWallet(walletId);
  const doc = { ...snapshot, walletId };
  await db.collection('snapshots').insertOne(doc);
  return doc;
}

async function listSnapshots(walletId, limit = 50) {
  const db = getDb();
  return db
    .collection('snapshots')
    .find({ walletId })
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
}

function cleanObj(obj = {}) {
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined) return;
    out[k] = v;
  });
  return out;
}

module.exports = {
  ensureWallet,
  getWallet,
  updateSettings,
  updatePlan,
  updateSubscription,
  findWalletByCustomerId,
  listWatchedWallets,
  addWatchedWallet,
  removeWatchedWallet,
  updateAlertState,
  setEmail,
  setPendingEmail,
  confirmEmail,
  buildSettingsSetOps,
  markReminderSent,
  storeSnapshot,
  listSnapshots
};
