// Append-only audit log for sensitive actions: data deletion, plan
// changes, lockouts, etc. Writes are best-effort — if Mongo is down we
// don't want to fail the user-visible action, but we do log to the
// structured logger so the entry isn't completely lost.
//
// Entries live in the `audit_log` collection with an index on
// (walletId, ts) for "what did this user do" queries.

function getDb() {
  return require('./db').getDb();
}

async function record(event, { logger = console } = {}) {
  const entry = {
    ts: new Date(),
    actor: event.actor || null,        // who initiated (walletId)
    target: event.target || null,      // who was affected (walletId)
    action: event.action,              // 'wallet_deleted', 'plan_changed', etc.
    detail: event.detail || null,
    requestId: event.requestId || null,
    sourceIp: event.sourceIp || null
  };
  try {
    const db = getDb();
    await db.collection('audit_log').insertOne(entry);
  } catch (err) {
    logger.warn && logger.warn('audit write failed', {
      action: entry.action,
      error: err.message
    });
  }
}

// Lazy index creation so importing this module from a worker that hasn't
// initialised db doesn't blow up.
async function ensureIndexes() {
  try {
    const db = getDb();
    // Optional retention. Default off — destructive-action audit logs
    // typically need multi-year retention for compliance. Set
    // AUDIT_LOG_RETENTION_DAYS to opt in (e.g. 2555 for 7 years).
    const retentionDays = Number(process.env.AUDIT_LOG_RETENTION_DAYS || 0);
    if (retentionDays > 0) {
      await db.collection('audit_log').createIndex(
        { ts: 1 },
        {
          expireAfterSeconds: retentionDays * 24 * 60 * 60,
          name: 'audit_log_ttl'
        }
      );
    } else {
      await db.collection('audit_log').createIndex({ ts: -1 });
    }
    await db.collection('audit_log').createIndex({ actor: 1, ts: -1 });
    await db.collection('audit_log').createIndex({ target: 1, ts: -1 });
    await db.collection('audit_log').createIndex({ action: 1, ts: -1 });
  } catch {
    // db not initialised yet — caller should retry later.
  }
}

module.exports = { record, ensureIndexes };
