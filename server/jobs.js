// Mongo-backed singleton lock for cron / alerts jobs.
//
// Pattern: try to insert a lock document with the given name. If insert
// succeeds, we hold the lock; release it in `finally`. If insert fails with
// a duplicate-key error, another worker holds it — back off and exit.
//
// The TTL index on `expiresAt` (set in db.js) means that if the holding
// worker crashes hard, the lock auto-releases after `ttlMs` so the next
// run can proceed.

const crypto = require('crypto');

async function withSingletonLock(db, { name, ttlMs = 10 * 60 * 1000, logger = console }, fn) {
  const lockId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const collection = db.collection('job_locks');

  let acquired = false;
  try {
    await collection.insertOne({ name, lockId, acquiredAt: now, expiresAt });
    acquired = true;
  } catch (err) {
    if (err && err.code === 11000) {
      logger.info && logger.info('job lock skipped', { name, reason: 'held by another worker' });
      return { skipped: true };
    }
    throw err;
  }

  try {
    const result = await fn();
    return { skipped: false, result };
  } finally {
    if (acquired) {
      try {
        // Only release the lock if we still own it (lockId match) — protects
        // against the case where TTL expired and another worker took it.
        await collection.deleteOne({ name, lockId });
      } catch (err) {
        logger.warn && logger.warn('job lock release failed', { name, error: err.message });
      }
    }
  }
}

module.exports = { withSingletonLock };
