const { MongoClient } = require('mongodb');

const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/pulse';
let client;
let db;

async function initDb() {
  if (db) return db;
  client = new MongoClient(uri);
  await client.connect();
  db = client.db();

  // indexes
  await db.collection('tokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('sessions').createIndex({ sessionId: 1 }, { unique: true });
  await db.collection('snapshots').createIndex({ walletId: 1, timestamp: -1 });
  await db.collection('wallets').createIndex({ walletId: 1 }, { unique: true });
  return db;
}

function getDb() {
  if (!db) throw new Error('DB not initialized');
  return db;
}

module.exports = { initDb, getDb };
