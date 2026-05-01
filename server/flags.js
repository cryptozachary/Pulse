// Runtime feature flags. Two layers, in priority order:
//
//   1. Mongo `feature_flags` collection — { key, enabled, rolloutPct,
//      description }. Lets you flip a flag without redeploying.
//   2. Env var `FEATURE_FLAGS=key1=on,key2=off` — handy for local dev /
//      tests, and acts as the default when Mongo isn't reachable.
//
// Flags are cached for 30s so we don't hit Mongo on every request.
//
// Use:
//   const flags = createFlagService();
//   if (await flags.isEnabled('new_score_v2', { walletId })) { ... }

const DEFAULT_TTL_MS = 30 * 1000;

function parseEnvFlags(raw) {
  const out = {};
  String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((entry) => {
      const [k, v] = entry.split('=').map((s) => s.trim());
      if (!k) return;
      out[k] = String(v || 'on').toLowerCase() === 'on' || String(v || 'on').toLowerCase() === 'true';
    });
  return out;
}

// Small deterministic hash so the same wallet always falls in the same
// rollout bucket — no `Math.random()` in the gating decision.
function hashTo01(input) {
  let h = 2166136261;
  const str = String(input || '');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 0xffffffff;
}

function createFlagService(deps = {}) {
  const ttlMs = deps.ttlMs || DEFAULT_TTL_MS;
  const envFlags = parseEnvFlags(process.env.FEATURE_FLAGS);
  const getDb = deps.getDb || (() => require('./db').getDb());
  let cache = null;
  let cacheLoadedAt = 0;

  async function loadFromDb() {
    try {
      const docs = await getDb().collection('feature_flags').find({}).toArray();
      const map = {};
      for (const doc of docs) map[doc.key] = doc;
      return map;
    } catch {
      return {};
    }
  }

  async function getMap() {
    const now = Date.now();
    if (cache && now - cacheLoadedAt < ttlMs) return cache;
    cache = await loadFromDb();
    cacheLoadedAt = now;
    return cache;
  }

  async function isEnabled(key, context = {}) {
    const dbFlags = await getMap();
    const dbDoc = dbFlags[key];
    if (dbDoc) {
      if (dbDoc.enabled === false) return false;
      if (typeof dbDoc.rolloutPct === 'number' && dbDoc.rolloutPct < 100) {
        const bucket = hashTo01(`${key}:${context.walletId || context.bucketKey || 'anon'}`);
        return bucket < dbDoc.rolloutPct / 100;
      }
      return Boolean(dbDoc.enabled);
    }
    if (key in envFlags) return envFlags[key];
    return false; // unknown flags default off — fail closed
  }

  function invalidate() {
    cache = null;
    cacheLoadedAt = 0;
  }

  return { isEnabled, invalidate };
}

module.exports = { createFlagService, parseEnvFlags, hashTo01 };
