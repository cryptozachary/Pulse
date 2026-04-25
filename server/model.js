const DEFAULT_SETTINGS = { snapshotFrequency: 'monthly', emailEnabled: true, preferredChainId: null };

function blankWallet(walletId) {
  return {
    walletId,
    email: null,
    emailPending: null,
    emailVerifiedAt: null,
    plan: 'free',
    subscriptionStatus: null,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    subscriptionCurrentPeriodEnd: null,
    watchlist: [],
    alertsEnabled: false,
    lastAlertCheck: null,
    lastAlertCheckBlockByChain: {},
    settings: { ...DEFAULT_SETTINGS },
    createdAt: new Date(),
    updatedAt: new Date()
  };
}

module.exports = { DEFAULT_SETTINGS, blankWallet };
