const express = require('express');
const path = require('path');

const defaultConfig = require('./config');
const defaultAuth = require('./auth');
const defaultStorage = require('./storage');
const defaultEmail = require('./email');
const { createEntitlementService } = require('./entitlements');
const { createPulseEngine } = require('./pulseEngine');
const { createNarrativeService } = require('./narrative');
const { createBillingService } = require('./billing');
const { renderCardSvg } = require('./cardRenderer');
const security = require('./security');
const {
  normalizeEmail,
  normalizeWallet,
  sanitizeSettingsPayload,
  sanitizeSnapshotPayload,
  sanitizeSnapshotRunPayload,
  sanitizeWatchlistEntry,
  sanitizeAlertsPayload
} = require('./validation');

const FREE_WATCHLIST_LIMIT = 1;
const PRO_WATCHLIST_LIMIT = 10;

function parseCookies(header = '') {
  return header
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .reduce((acc, item) => {
      const index = item.indexOf('=');
      if (index === -1) return acc;
      const key = item.slice(0, index).trim();
      const value = item.slice(index + 1).trim();
      acc[key] = decodeURIComponent(value);
      return acc;
    }, {});
}

function createApp(deps = {}) {
  const config = deps.config || defaultConfig;
  const auth = deps.auth || defaultAuth;
  const storage = deps.storage || defaultStorage;
  const email = deps.email || defaultEmail;
  const entitlementService =
    deps.entitlements || createEntitlementService({ proWallets: config.entitlements.proWallets });
  const pulseEngine = deps.pulseEngine || createPulseEngine({ rpcUrls: config.rpcUrls });
  const narrativeService = deps.narrative || createNarrativeService({ config });
  const billing = deps.billing || createBillingService({ config, storage });
  const logger = deps.logger || console;

  const app = express();
  const publicDir = path.resolve(__dirname, '..', 'public');

  app.set('trust proxy', true);

  // Stripe webhook must see the raw body BEFORE express.json() consumes it.
  app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
    const signature = req.headers['stripe-signature'];
    if (!signature) return res.status(400).send('missing signature');
    let event;
    try {
      event = billing.verifyWebhook(req.body, signature);
    } catch (err) {
      logger.warn && logger.warn('stripe webhook verify failed:', err.message);
      return res.status(400).send(`invalid signature: ${err.message}`);
    }
    try {
      await billing.handleEvent(event);
    } catch (err) {
      logger.error && logger.error('stripe webhook handler failed:', err.message);
      return res.status(500).send('webhook handler failed');
    }
    res.json({ received: true });
  });

  app.use(express.json({ limit: '1mb' }));
  app.use((req, _res, next) => {
    req.cookies = parseCookies(req.headers.cookie || '');
    next();
  });
  app.use(security.createRequestLogger({ logger }));
  app.use(security.attachCorsHeaders({ appOrigin: config.appOrigin }));
  app.use(
    security.createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.max
    })
  );

  app.use(async (req, _res, next) => {
    const sessionId = req.cookies[config.session.cookieName] || null;
    req.sessionId = sessionId;
    req.session = await auth.getSession(sessionId);
    req.sessionWallet = req.session ? req.session.walletId : null;
    next();
  });

  app.use(security.enforceTrustedOrigin({ appOrigin: config.appOrigin }));

  function authLimiterKey(req) {
    return `${req.ip || req.socket.remoteAddress || 'anon'}:${req.path}`;
  }

  const authLimiter = security.createRateLimiter({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.authMax,
    keyFn: authLimiterKey
  });
  const snapshotLimiter = security.createRateLimiter({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.snapshotMax,
    keyFn: authLimiterKey
  });
  const cardLimiter = security.createRateLimiter({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.cardMax || 60,
    keyFn: authLimiterKey
  });

  async function getWalletProfile(walletId) {
    let wallet = await storage.getWallet(walletId);
    const plan = entitlementService.getPlan(walletId, wallet);
    if (wallet.plan !== plan) {
      await storage.updatePlan(walletId, plan);
      wallet = { ...wallet, plan };
    }
    return wallet;
  }

  function requireWalletAccess(req, res, next) {
    if (!req.sessionWallet) {
      return res.status(401).json({ error: 'wallet session required' });
    }
    try {
      req.walletId = normalizeWallet(req.params.id);
    } catch {
      return res.status(400).json({ error: 'invalid wallet id' });
    }
    if (req.walletId !== req.sessionWallet) {
      return res.status(403).json({ error: 'wallet access denied' });
    }
    next();
  }

  app.post('/auth/request', authLimiter, async (req, res) => {
    if (!req.sessionWallet) return res.status(401).json({ error: 'wallet session required' });
    try {
      const emailAddress = normalizeEmail((req.body || {}).email);
      await storage.setPendingEmail(req.sessionWallet, emailAddress);
      const link = await auth.issueMagicLink(req.sessionWallet, emailAddress);
      await email.sendEmail(emailAddress, 'Confirm your Pulse email', `Confirm email: ${link}`);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid email' });
    }
  });

  app.post('/auth/wallet/challenge', authLimiter, async (req, res) => {
    try {
      const challenge = await auth.issueWalletChallenge(normalizeWallet((req.body || {}).wallet));
      res.json(challenge);
    } catch {
      res.status(400).json({ error: 'invalid wallet' });
    }
  });

  app.post('/auth/wallet/verify', authLimiter, async (req, res) => {
    const { wallet, nonce, signature } = req.body || {};
    if (!wallet || !nonce || !signature) {
      return res.status(400).json({ error: 'wallet, nonce, and signature required' });
    }
    try {
      const sessionDoc = await auth.verifyWalletChallenge(wallet, nonce, signature);
      if (!sessionDoc) return res.status(401).json({ error: 'invalid signature or challenge' });
      res.cookie(config.session.cookieName, sessionDoc.sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.session.secureCookies,
        expires: sessionDoc.expiresAt
      });
      res.json({ ok: true, wallet: sessionDoc.walletId, expiresAt: sessionDoc.expiresAt });
    } catch {
      res.status(400).json({ error: 'invalid wallet verification payload' });
    }
  });

  app.get('/auth/verify', async (req, res) => {
    const doc = await auth.consumeToken(req.query.token);
    if (!doc || doc.kind !== 'email_magic_link') {
      return res.status(400).json({ error: 'invalid or expired token' });
    }
    await storage.confirmEmail(doc.walletId, doc.email);
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.post('/auth/logout', async (req, res) => {
    await auth.destroySession(req.sessionId);
    res.clearCookie(config.session.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.session.secureCookies
    });
    res.json({ ok: true });
  });

  app.get('/auth/session', async (req, res) => {
    if (!req.sessionWallet) return res.json({ authenticated: false });
    const wallet = await getWalletProfile(req.sessionWallet);
    res.json({ authenticated: true, walletId: req.sessionWallet, wallet });
  });

  // Farcaster Frame — returns HTML with frame meta tags pointing at the card SVG.
  app.get('/api/wallet/:id/snapshots/:month/frame', cardLimiter, async (req, res) => {
    let walletId;
    try {
      walletId = normalizeWallet(req.params.id);
    } catch {
      return res.status(400).send('invalid wallet id');
    }
    const snapshots = await storage.listSnapshots(walletId);
    const snapshot =
      snapshots.find((item) => (item.month || item.timestamp || '').startsWith(req.params.month)) ||
      snapshots[0];
    if (!snapshot) return res.status(404).send('not found');
    const imageUrl = `${config.baseUrl}/api/wallet/${walletId}/snapshots/${req.params.month}/card.svg`;
    const pageUrl = `${config.baseUrl}/`;
    const title = `Pulse ${snapshot.overall} · ${snapshot.networkName || ''}`.trim();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html><head>
<meta charset="utf-8" />
<title>${title}</title>
<meta property="og:title" content="${title}" />
<meta property="og:image" content="${imageUrl}" />
<meta property="fc:frame" content="vNext" />
<meta property="fc:frame:image" content="${imageUrl}" />
<meta property="fc:frame:image:aspect_ratio" content="1.91:1" />
<meta property="fc:frame:button:1" content="Open Pulse" />
<meta property="fc:frame:button:1:action" content="link" />
<meta property="fc:frame:button:1:target" content="${pageUrl}" />
</head><body></body></html>`);
  });

  // Public card endpoint — wallet data is on-chain; just rate-limited.
  app.get('/api/wallet/:id/snapshots/:month/card.svg', cardLimiter, async (req, res) => {
    let walletId;
    try {
      walletId = normalizeWallet(req.params.id);
    } catch {
      return res.status(400).json({ error: 'invalid wallet id' });
    }
    const snapshots = await storage.listSnapshots(walletId);
    const snapshot =
      snapshots.find((item) => (item.month || item.timestamp || '').startsWith(req.params.month)) ||
      snapshots[0];
    if (!snapshot) return res.status(404).json({ error: 'not found' });
    const previous = snapshots.find(
      (item) => new Date(item.timestamp) < new Date(snapshot.timestamp)
    );
    const svg = renderCardSvg(snapshot, previous || null);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(svg);
  });

  app.use('/api/wallet/:id', requireWalletAccess);

  app.post('/api/wallet/:id/entitlements/refresh', async (req, res) => {
    const wallet = await getWalletProfile(req.walletId);
    res.json({ wallet });
  });

  app.get('/api/wallet/:id/profile', async (req, res) => {
    const wallet = await getWalletProfile(req.walletId);
    res.json({ wallet });
  });

  app.get('/api/wallet/:id/snapshots', async (req, res) => {
    const snapshots = await storage.listSnapshots(req.walletId);
    res.json({ snapshots });
  });

  app.get('/api/wallet/:id/snapshots/:month', async (req, res) => {
    const snapshots = await storage.listSnapshots(req.walletId);
    const snap = snapshots.find((item) => (item.month || item.timestamp || '').startsWith(req.params.month));
    if (!snap) return res.status(404).json({ error: 'not found' });
    res.json({ snapshot: snap });
  });

  app.get('/api/wallet/:id/changes/:month', async (req, res) => {
    const snapshots = await storage.listSnapshots(req.walletId);
    const current = snapshots.find((item) => (item.month || '').startsWith(req.params.month));
    if (!current) return res.status(404).json({ error: 'not found' });
    const previous = snapshots.find((item) => new Date(item.timestamp) < new Date(current.timestamp));
    res.json({ snapshot: current, previous });
  });

  app.post('/api/wallet/:id/snapshots/run', snapshotLimiter, async (req, res) => {
    try {
      const payload = sanitizeSnapshotRunPayload(req.body || {});
      const wallet = await getWalletProfile(req.walletId);
      const chainId = payload.chainId || (wallet.settings || {}).preferredChainId;
      if (!chainId) {
        return res.status(400).json({ error: 'preferred chain required' });
      }
      const existing = await storage.listSnapshots(req.walletId, 2);
      const previous = existing[0] || null;
      const snapshot = await pulseEngine.createSnapshot({
        walletId: req.walletId,
        chainId,
        previous,
        trigger: payload.trigger
      });

      const narrative = await narrativeService.generate({ snapshot, previous });
      const enriched = {
        ...snapshot,
        narrative: narrative.text,
        narrativeSource: narrative.source,
        narrativeModel: narrative.model || null,
        month: snapshot.timestamp.slice(0, 7)
      };

      await storage.updateSettings(req.walletId, { preferredChainId: chainId });
      const stored = await storage.storeSnapshot(req.walletId, enriched);
      res.json({ snapshot: stored, previous });
    } catch (err) {
      res.status(400).json({ error: err.message || 'snapshot failed' });
    }
  });

  app.post('/api/wallet/:id/snapshots', async (req, res) => {
    try {
      const snapshot = sanitizeSnapshotPayload(req.body);
      const stored = await storage.storeSnapshot(req.walletId, {
        ...snapshot,
        month: snapshot.timestamp.slice(0, 7)
      });
      res.json({ snapshot: stored });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid snapshot' });
    }
  });

  app.patch('/api/wallet/:id/settings', async (req, res) => {
    try {
      const updates = sanitizeSettingsPayload(req.body || {});
      const wallet = await getWalletProfile(req.walletId);
      if (updates.emailEnabled && !wallet.email) {
        return res.status(400).json({ error: 'verify an email before enabling reminders' });
      }
      if (updates.emailEnabled && wallet.plan !== 'pro') {
        return res.status(402).json({ error: 'monthly email digest is a Pulse Pro feature' });
      }
      const settings = await storage.updateSettings(req.walletId, updates);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid settings' });
    }
  });

  app.get('/api/wallet/:id/watchlist', async (req, res) => {
    const entries = await storage.listWatchedWallets(req.walletId);
    res.json({ watchlist: entries });
  });

  app.post('/api/wallet/:id/watchlist', async (req, res) => {
    try {
      const entry = sanitizeWatchlistEntry(req.body || {});
      const wallet = await getWalletProfile(req.walletId);
      const current = await storage.listWatchedWallets(req.walletId);
      const limit = wallet.plan === 'pro' ? PRO_WATCHLIST_LIMIT : FREE_WATCHLIST_LIMIT;
      if (current.length >= limit) {
        return res.status(402).json({
          error:
            wallet.plan === 'pro'
              ? `Watchlist limit is ${PRO_WATCHLIST_LIMIT}.`
              : `Free plan allows ${FREE_WATCHLIST_LIMIT} watched wallet. Upgrade to Pulse Pro for up to ${PRO_WATCHLIST_LIMIT}.`
        });
      }
      const next = await storage.addWatchedWallet(req.walletId, entry);
      res.json({ watchlist: next });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid watchlist entry' });
    }
  });

  app.delete('/api/wallet/:id/watchlist/:target', async (req, res) => {
    try {
      const target = normalizeWallet(req.params.target);
      const next = await storage.removeWatchedWallet(req.walletId, target);
      res.json({ watchlist: next });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid watchlist target' });
    }
  });

  app.patch('/api/wallet/:id/alerts', async (req, res) => {
    try {
      const updates = sanitizeAlertsPayload(req.body || {});
      const wallet = await getWalletProfile(req.walletId);
      if (updates.alertsEnabled && wallet.plan !== 'pro') {
        return res.status(402).json({ error: 'Approval alerts are a Pulse Pro feature' });
      }
      if (updates.alertsEnabled && !wallet.email) {
        return res.status(400).json({ error: 'verify an email before enabling alerts' });
      }
      await storage.updateAlertState(req.walletId, updates);
      const refreshed = await getWalletProfile(req.walletId);
      res.json({ alertsEnabled: Boolean(refreshed.alertsEnabled) });
    } catch (err) {
      res.status(400).json({ error: err.message || 'invalid alerts payload' });
    }
  });

  app.post('/api/wallet/:id/billing/checkout', async (req, res) => {
    if (!billing.isEnabled()) {
      return res.status(503).json({ error: 'billing not configured' });
    }
    try {
      const session = await billing.createCheckoutSession({
        walletId: req.walletId,
        returnUrl: (req.body || {}).returnUrl || null
      });
      res.json(session);
    } catch (err) {
      res.status(400).json({ error: err.message || 'checkout failed' });
    }
  });

  app.post('/api/wallet/:id/billing/portal', async (req, res) => {
    if (!billing.isEnabled()) {
      return res.status(503).json({ error: 'billing not configured' });
    }
    try {
      const session = await billing.createPortalSession({
        walletId: req.walletId,
        returnUrl: (req.body || {}).returnUrl || null
      });
      res.json(session);
    } catch (err) {
      res.status(400).json({ error: err.message || 'portal failed' });
    }
  });

  app.get('/health', (_req, res) => res.json({ ok: true, billing: billing.isEnabled() }));
  app.use(express.static(publicDir));
  app.get('/', (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

  return app;
}

module.exports = { createApp };
