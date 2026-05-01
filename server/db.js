const { MongoClient } = require('mongodb');

const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/pulse';
const dbName = process.env.MONGO_DB_NAME || 'pulse';
let client;
let db;

async function initDb() {
  if (db) return db;
  client = new MongoClient(uri);
  await client.connect();
  // Force the Pulse database name regardless of what's in the URI path.
  // Many shared dev URIs have a leftover db name in them; we don't want to
  // accidentally write user data into someone else's collection.
  db = client.db(dbName);

  // indexes
  await db.collection('tokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('sessions').createIndex({ sessionId: 1 }, { unique: true });
  await db.collection('sessions').createIndex({ walletId: 1 });
  await db.collection('snapshots').createIndex({ walletId: 1, timestamp: -1 });
  await db.collection('wallets').createIndex({ walletId: 1 }, { unique: true });
  await db.collection('processed_events').createIndex({ eventId: 1 }, { unique: true });
  // Keep processed-event records for 30 days, then auto-purge.
  await db.collection('processed_events').createIndex(
    { processedAt: 1 },
    { expireAfterSeconds: 30 * 24 * 60 * 60 }
  );
  // Singleton job locks: TTL on `expiresAt` so a crashed worker can't hold
  // a lock forever.
  await db.collection('job_locks').createIndex({ name: 1 }, { unique: true });
  await db.collection('job_locks').createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
  );
  // Migration ledger.
  await db.collection('migrations').createIndex({ id: 1 }, { unique: true });
  // Sent-alert dedupe — survives crashes and deployments. 90-day TTL.
  await db.collection('sent_alerts').createIndex({ key: 1 }, { unique: true });
  await db.collection('sent_alerts').createIndex(
    { ts: 1 },
    { expireAfterSeconds: 90 * 24 * 60 * 60 }
  );
  return db;
}

function getDb() {
  if (!db) throw new Error('DB not initialized');
  return db;
}

async function ping() {
  if (!db) return false;
  try {
    await db.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

async function closeDb() {
  if (client) {
    try {
      await client.close();
    } finally {
      client = null;
      db = null;
    }
  }
}

module.exports = { initDb, getDb, ping, closeDb };
