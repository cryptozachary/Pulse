const crypto = require('crypto');

function createRequestLogger({ logger = console } = {}) {
  return (req, res, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () => {
      const fields = {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        wallet: req.sessionWallet || null
      };
      // Prefer structured logger.info if available; otherwise fall back to .log.
      if (typeof logger.info === 'function') {
        logger.info('req', fields);
      } else {
        logger.log('[req]', JSON.stringify(fields));
      }
    });
    next();
  };
}

function createRateLimiter({ windowMs = 60_000, max = 60, keyFn } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = keyFn ? keyFn(req) : req.ip || req.socket.remoteAddress || 'anon';
    const bucket = buckets.get(key);
    if (!bucket || now - bucket.startedAt >= windowMs) {
      buckets.set(key, { count: 1, startedAt: now });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((windowMs - (now - bucket.startedAt)) / 1000));
      return res.status(429).json({ error: 'rate limit exceeded' });
    }
    return next();
  };
}

function attachCorsHeaders({ appOrigin }) {
  return (req, res, next) => {
    if (appOrigin && req.headers.origin === appOrigin) {
      res.header('Access-Control-Allow-Origin', appOrigin);
      res.header('Access-Control-Allow-Credentials', 'true');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  };
}

function extractAllowedOrigins(req, configOrigin) {
  const origins = new Set();
  if (configOrigin) origins.add(configOrigin);
  if (req.headers.host) {
    const protocol = req.secure ? 'https' : 'http';
    origins.add(`${protocol}://${req.headers.host}`);
  }
  return origins;
}

function enforceTrustedOrigin({ appOrigin }) {
  return (req, res, next) => {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return next();
    if (!req.sessionId) return next();

    const allowedOrigins = extractAllowedOrigins(req, appOrigin);
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) return next();

    const referer = req.headers.referer;
    if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (allowedOrigins.has(refererOrigin)) return next();
      } catch {
        return res.status(403).json({ error: 'untrusted referer' });
      }
    }

    return res.status(403).json({ error: 'untrusted origin' });
  };
}

// Hand-rolled security headers — no helmet dep needed for the few we want.
// CSP is a single fixed policy: we don't load anything cross-origin except
// Google Fonts (declared in index.html) and the ethers ESM CDN. If you
// add a new external resource, update the policy.
function attachSecurityHeaders({ isProduction = false } = {}) {
  const csp = [
    "default-src 'self'",
    // ethers + Sentry are self-hosted under /vendor/ so 'self' is enough
    // for script. The 'unsafe-inline' is for the small inline Sentry
    // bootstrap; replaceable with a nonce when we have a proper templater.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    // Wallet, RPC, Pulse API, Sentry ingest, Stripe.
    "connect-src 'self' https: wss:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
    "object-src 'none'",
    "upgrade-insecure-requests"
  ].join('; ');

  return (_req, res, next) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'geolocation=(), microphone=(), camera=(), payment=(self "https://checkout.stripe.com")'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (isProduction) {
      // Only assert HSTS in production — else local dev over plain http breaks.
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }
    next();
  };
}

module.exports = {
  attachCorsHeaders,
  attachSecurityHeaders,
  createRateLimiter,
  createRequestLogger,
  enforceTrustedOrigin
};
