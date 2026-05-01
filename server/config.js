require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

function parseCsv(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

module.exports = {
  port: process.env.PORT || 4000,
  baseUrl: process.env.BASE_URL || 'http://localhost:4000',
  appOrigin: process.env.APP_ORIGIN || null,
  session: {
    cookieName: process.env.SESSION_COOKIE_NAME || 'pulse_session',
    ttlMs: Number(process.env.SESSION_TTL_MS || 1000 * 60 * 60 * 24 * 30),
    secureCookies: process.env.SECURE_COOKIES ? process.env.SECURE_COOKIES === 'true' : isProduction
  },
  entitlements: {
    proWallets: parseCsv(process.env.PRO_WALLETS)
  },
  rpcUrls: {
    1: process.env.ETHEREUM_RPC_URL || process.env.ALCHEMY_API_URL || null,
    10: process.env.OPTIMISM_RPC_URL || null,
    137: process.env.POLYGON_RPC_URL || null,
    324: process.env.ZKSYNC_RPC_URL || null,
    8453: process.env.BASE_RPC_URL || null,
    42161: process.env.ARBITRUM_RPC_URL || null
  },
  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    max: Number(process.env.RATE_LIMIT_MAX || 120),
    authMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
    snapshotMax: Number(process.env.SNAPSHOT_RATE_LIMIT_MAX || 12),
    cardMax: Number(process.env.CARD_RATE_LIMIT_MAX || 60)
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || 'pulse@localhost'
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || null,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || null,
    priceId: process.env.STRIPE_PRICE_ID || null,
    successUrl: process.env.STRIPE_SUCCESS_URL || null,
    cancelUrl: process.env.STRIPE_CANCEL_URL || null,
    automaticTaxEnabled: process.env.STRIPE_AUTOMATIC_TAX === 'true'
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY || null,
    model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001',
    // Hard cap on the number of Claude narrative calls per UTC day across
    // *all* wallets. Defends against a runaway scenario (many wallets,
    // each within their own per-wallet daily cap, summing to a surprise
    // bill). 0 disables the cap.
    dailyCallCap: Number(process.env.ANTHROPIC_DAILY_CAP || 1000)
  },
  errorTracking: {
    dsn: process.env.SENTRY_DSN || null,
    browserDsn: process.env.SENTRY_BROWSER_DSN || null,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development'
  },
  budgets: {
    freeSnapshotsPerDay: Number(process.env.FREE_SNAPSHOTS_PER_DAY || 5),
    proSnapshotsPerDay: Number(process.env.PRO_SNAPSHOTS_PER_DAY || 60)
  }
};

function validateConfig(cfg = module.exports) {
  const errors = [];
  const warnings = [];

  if (!process.env.MONGO_URI && isProduction) {
    errors.push('MONGO_URI is required in production');
  }
  if (!Object.values(cfg.rpcUrls).some(Boolean)) {
    warnings.push('No chain RPC URLs configured — server snapshots will fail for every chain');
  }
  if (cfg.stripe.secretKey || cfg.stripe.priceId || cfg.stripe.webhookSecret) {
    if (!cfg.stripe.secretKey) errors.push('STRIPE_SECRET_KEY required when any Stripe var is set');
    if (!cfg.stripe.priceId) errors.push('STRIPE_PRICE_ID required when any Stripe var is set');
    if (!cfg.stripe.webhookSecret) errors.push('STRIPE_WEBHOOK_SECRET required when any Stripe var is set');
  }
  if (cfg.anthropic.apiKey && !/^sk-ant-/.test(cfg.anthropic.apiKey)) {
    warnings.push('ANTHROPIC_API_KEY does not look like a valid key');
  }
  if (isProduction) {
    if (!cfg.appOrigin) warnings.push('APP_ORIGIN not set in production — CSRF protection is weaker');
    if (!cfg.errorTracking.dsn) warnings.push('SENTRY_DSN not set in production — errors will only hit stdout');
  }

  return { errors, warnings, ok: errors.length === 0 };
}

module.exports.validateConfig = validateConfig;
