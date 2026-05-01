const config = require('./config');
const { port, validateConfig } = config;
const { createApp } = require('./app');
const { initDb, closeDb, getDb } = require('./db');
const { initErrorTracking } = require('./observability');
const { createLogger } = require('./logger');
const { runMigrations } = require('./migrations');
const audit = require('./audit');

const logger = createLogger();

const validation = validateConfig();
validation.warnings.forEach((w) => logger.warn('config warning', { detail: w }));
if (!validation.ok) {
  validation.errors.forEach((e) => logger.error('config error', { detail: e }));
  logger.error('boot refused', { reason: 'invalid config' });
  process.exit(1);
}

initErrorTracking(config);

let httpServer;

async function shutdown(signal) {
  logger.info('shutdown', { signal });
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await closeDb();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('unhandledRejection', { error: reason && reason.message });
});
process.on('uncaughtException', (err) => {
  logger.error('uncaughtException', { error: err.message, stack: err.stack });
  // Best practice: exit so the process manager can restart us cleanly.
  shutdown('uncaughtException').catch(() => process.exit(1));
});

initDb()
  .then(async (db) => {
    const migrationResult = await runMigrations(db, { logger });
    if (migrationResult.applied.length) {
      logger.info('migrations applied', { ids: migrationResult.applied });
    }
    await audit.ensureIndexes();
    const app = createApp({ logger, getDbPing: async () => {
      try { await getDb().command({ ping: 1 }); return true; } catch { return false; }
    } });
    httpServer = app.listen(port, () => logger.info('boot', { port }));
  })
  .catch((err) => {
    logger.error('db init failed', { error: err.message });
    process.exit(1);
  });
