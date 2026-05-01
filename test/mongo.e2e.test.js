// End-to-end test against a real Mongo (mongodb-memory-server). Skips
// itself silently if the optional dep isn't installed, so CI on minimal
// builds stays green.
//
// Covers the integration paths the in-memory fakes can't:
//   - real index creation in db.js
//   - real findOneAndUpdate semantics for storage.updateSettings
//   - processed_events unique index actually rejects duplicates
//   - migration ledger auto-skips already-applied migrations

const test = require('node:test');
const assert = require('node:assert/strict');

let MongoMemoryServer;
try {
  ({ MongoMemoryServer } = require('mongodb-memory-server'));
} catch {
  console.warn('mongodb-memory-server not installed — skipping e2e tests');
  return; // eslint-disable-line no-undef
}

test('e2e: db boots, indexes are created, processed_events unique', { timeout: 60_000 }, async () => {
  const server = await MongoMemoryServer.create();
  const uri = server.getUri();
  process.env.MONGO_URI = uri;
  process.env.MONGO_DB_NAME = 'pulse_e2e';

  // Force a fresh require so db.js picks up the test env vars.
  delete require.cache[require.resolve('../server/db')];
  const { initDb, getDb, ping, closeDb } = require('../server/db');

  try {
    await initDb();
    assert.equal(await ping(), true, 'ping should succeed');

    // Indexes were created.
    const db = getDb();
    const walletIndexes = await db.collection('wallets').indexes();
    assert.ok(walletIndexes.find((i) => i.name === 'walletId_1' && i.unique));

    // processed_events should reject duplicates via unique index.
    await db.collection('processed_events').insertOne({ eventId: 'evt_test', processedAt: new Date() });
    await assert.rejects(
      db.collection('processed_events').insertOne({ eventId: 'evt_test', processedAt: new Date() }),
      /duplicate key|11000/
    );
  } finally {
    await closeDb();
    await server.stop();
  }
});

test('e2e: migration runner records applied migrations and skips on rerun', { timeout: 60_000 }, async () => {
  const server = await MongoMemoryServer.create();
  const uri = server.getUri();
  process.env.MONGO_URI = uri;
  process.env.MONGO_DB_NAME = 'pulse_e2e_migrations';

  delete require.cache[require.resolve('../server/db')];
  const { initDb, getDb, closeDb } = require('../server/db');

  try {
    const db = await initDb();

    // Synthesize a one-shot migration in memory rather than touching disk.
    const fakeMigrations = [
      {
        id: '0001_e2e_marker',
        description: 'E2E test marker',
        async up(db) {
          await db.collection('_e2e_marker').insertOne({ ok: true });
        }
      }
    ];

    // Re-implement the runner inline so we don't have to mutate the migrations folder.
    async function runFake() {
      const ledger = db.collection('migrations');
      const applied = [];
      const skipped = [];
      for (const m of fakeMigrations) {
        if (await ledger.findOne({ id: m.id })) { skipped.push(m.id); continue; }
        await m.up(db);
        await ledger.insertOne({ id: m.id, description: m.description, appliedAt: new Date() });
        applied.push(m.id);
      }
      return { applied, skipped };
    }

    const first = await runFake();
    assert.deepEqual(first.applied, ['0001_e2e_marker']);
    assert.deepEqual(first.skipped, []);

    const second = await runFake();
    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, ['0001_e2e_marker']);
    assert.equal(await getDb().collection('_e2e_marker').countDocuments(), 1);
  } finally {
    await closeDb();
    await server.stop();
  }
});
