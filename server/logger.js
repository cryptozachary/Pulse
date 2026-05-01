// Tiny structured logger. Emits one JSON object per line so anything
// downstream (CloudWatch, Loki, Datadog, etc.) can parse it without a
// custom format. No deps; we don't need pino's bells.
//
// Usage:
//   const logger = createLogger();
//   logger.info('req', { method: 'GET', path: '/health' });
//   logger.warn('billing webhook bad signature', { eventId });
//
// Tests can pass a custom sink to assert on emitted lines.

function createLogger({ sink = console.log, level = process.env.LOG_LEVEL || 'info', service = 'pulse' } = {}) {
  const levels = { debug: 10, info: 20, warn: 30, error: 40 };
  const threshold = levels[level] ?? levels.info;

  function emit(lvl, msg, fields) {
    if ((levels[lvl] || 0) < threshold) return;
    const record = {
      ts: new Date().toISOString(),
      level: lvl,
      service,
      msg,
      ...(fields || {})
    };
    try {
      sink(JSON.stringify(record));
    } catch {
      // If JSON.stringify chokes (circular refs, etc.) fall back to a
      // best-effort plain string so we never lose the log line entirely.
      sink(`{"ts":"${record.ts}","level":"${lvl}","msg":${JSON.stringify(String(msg))}}`);
    }
  }

  return {
    debug: (msg, fields) => emit('debug', msg, fields),
    info: (msg, fields) => emit('info', msg, fields),
    warn: (msg, fields) => emit('warn', msg, fields),
    error: (msg, fields) => emit('error', msg, fields),
    // Compatibility shim for code that still calls `logger.log(...)` (express,
    // older modules). Lines come through as info-level with the args joined.
    log: (...args) => emit('info', args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
  };
}

module.exports = { createLogger };
