const { normalizeWallet } = require('./validation');

const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);

function createEntitlementService({ proWallets = [] } = {}) {
  const normalized = new Set();
  proWallets.forEach((walletId) => {
    try {
      normalized.add(normalizeWallet(walletId));
    } catch {
      // Ignore malformed allowlist entries.
    }
  });

  function getPlan(walletId, wallet = null) {
    try {
      const normalizedId = normalizeWallet(walletId);
      if (normalized.has(normalizedId)) return 'pro';
      if (wallet && wallet.subscriptionStatus && ACTIVE_STATUSES.has(wallet.subscriptionStatus)) {
        return 'pro';
      }
      return 'free';
    } catch {
      return 'free';
    }
  }

  return { getPlan };
}

module.exports = { createEntitlementService };
