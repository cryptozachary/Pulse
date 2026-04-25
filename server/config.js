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
    cancelUrl: process.env.STRIPE_CANCEL_URL || null
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY || null,
    model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001'
  }
};
