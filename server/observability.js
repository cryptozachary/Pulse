// Optional Sentry integration. No-ops if @sentry/node isn't installed
// or no DSN is configured, so dev/test envs don't need to ship Sentry.
let Sentry = null;
let initialized = false;

const ETH_ADDRESS_RE = /\b0x[a-fA-F0-9]{40}\b/g;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Replace any wallet address with a 0x-prefixed first-six-hex-chars (so
// it's still useful for grouping bugs by wallet) and any email with
// `[email]`. Walks objects recursively to a bounded depth so we don't
// chase circular refs.
function scrubPii(value, depth = 0) {
  if (depth > 6 || value == null) return value;
  if (typeof value === 'string') {
    return value
      .replace(ETH_ADDRESS_RE, (m) => `${m.slice(0, 8)}…`)
      .replace(EMAIL_RE, '[email]');
  }
  if (Array.isArray(value)) return value.map((v) => scrubPii(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      // Drop common credential-looking keys outright.
      if (/^(authorization|cookie|password|secret|token|api[-_]?key)$/i.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrubPii(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function initErrorTracking(config) {
  if (initialized) return Sentry;
  if (!config || !config.errorTracking || !config.errorTracking.dsn) return null;
  try {
    Sentry = require('@sentry/node');
    Sentry.init({
      dsn: config.errorTracking.dsn,
      environment: config.errorTracking.environment,
      tracesSampleRate: 0.1,
      // Scrub wallet addresses and emails out of every event before it
      // leaves the box. Keeps Sentry usable for triage without shipping PII.
      beforeSend(event) {
        try {
          if (event.request) {
            event.request = scrubPii(event.request);
          }
          if (event.extra) event.extra = scrubPii(event.extra);
          if (event.contexts) event.contexts = scrubPii(event.contexts);
          if (event.user && event.user.email) event.user.email = '[email]';
          if (event.user && event.user.ip_address) event.user.ip_address = null;
          if (Array.isArray(event.breadcrumbs)) {
            event.breadcrumbs = event.breadcrumbs.map((b) => ({
              ...b,
              message: scrubPii(b.message),
              data: scrubPii(b.data)
            }));
          }
          if (event.message) event.message = scrubPii(event.message);
        } catch {
          // If scrubbing throws, drop the event rather than risk shipping PII.
          return null;
        }
        return event;
      }
    });
    initialized = true;
    console.log(`[observability] Sentry initialized (env=${config.errorTracking.environment})`);
    return Sentry;
  } catch (err) {
    console.warn('[observability] Sentry SDK not installed; skipping. ' + err.message);
    return null;
  }
}

function captureException(err, context = {}) {
  if (Sentry) {
    Sentry.captureException(err, { extra: context });
    return;
  }
  // Fallback: emit a structured JSON line so log aggregators can pick it up
  // even when Sentry isn't configured.
  const record = {
    ts: new Date().toISOString(),
    level: 'error',
    service: 'pulse',
    msg: 'captured exception',
    error: err && err.message,
    stack: err && err.stack,
    ...context
  };
  try {
    console.error(JSON.stringify(record));
  } catch {
    console.error(`[error] ${err && err.message}`);
  }
}

function expressErrorHandler() {
  return (err, req, res, _next) => {
    captureException(err, {
      method: req.method,
      url: req.originalUrl,
      requestId: req.requestId,
      walletId: req.sessionWallet || null
    });
    if (res.headersSent) return;
    res.status(500).json({ error: 'internal error', requestId: req.requestId });
  };
}

module.exports = { initErrorTracking, captureException, expressErrorHandler, scrubPii };
