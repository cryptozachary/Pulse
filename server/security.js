const crypto = require('crypto');

function createRequestLogger({ logger = console } = {}) {
  return (req, res, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () => {
      logger.log(
        `[req] ${requestId} ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`
      );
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

module.exports = {
  attachCorsHeaders,
  createRateLimiter,
  createRequestLogger,
  enforceTrustedOrigin
};
