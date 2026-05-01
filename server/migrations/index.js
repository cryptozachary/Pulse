// Lightweight DB migration runner. Each migration is a numbered file in
// this folder exporting `{ id, description, up(db) }`. Applied IDs are
// recorded in the `migrations` collection so we never run the same one
// twice. There's no `down` — production migrations should always be
// forward-only; if you need to revert, write a new migration that does so.
//
// Add a migration by creating `server/migrations/0001_xyz.js`:
//   module.exports = {
//     id: '0001_xyz',
//     description: 'Backfill foo on every wallet',
//     async up(db) { ... }
//   };
//
// Then `runMigrations` is invoked from boot in `server/index.js`.

const fs = require('fs');
const path = require('path');

function loadMigrations(dir = __dirname) {
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d+.*\.js$/.test(f) && f !== 'index.js')
    .sort()
    .map((file) => {
      const mod = require(path.join(dir, file));
      if (!mod.id || typeof mod.up !== 'function') {
        throw new Error(`Invalid migration file ${file}: missing { id, up }`);
      }
      return mod;
    });
}

async function runMigrations(db, { logger = console } = {}) {
  const migrations = loadMigrations();
  if (!migrations.length) {
    logger.info && logger.info('migrations: none defined');
    return { applied: [], skipped: [] };
  }

  const ledger = db.collection('migrations');
  const applied = [];
  const skipped = [];

  for (const migration of migrations) {
    const existing = await ledger.findOne({ id: migration.id });
    if (existing) {
      skipped.push(migration.id);
      continue;
    }
    logger.info && logger.info('migration applying', {
      id: migration.id,
      description: migration.description
    });
    try {
      await migration.up(db);
      await ledger.insertOne({
        id: migration.id,
        description: migration.description || null,
        appliedAt: new Date()
      });
      applied.push(migration.id);
    } catch (err) {
      logger.error && logger.error('migration failed', { id: migration.id, error: err.message });
      throw err;
    }
  }

  return { applied, skipped };
}

module.exports = { runMigrations, loadMigrations };
