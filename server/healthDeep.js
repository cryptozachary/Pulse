// Deep health probe — checks each external dependency with a short timeout
// and returns a per-component status. Distinct from /health (which is just
// "can I serve traffic?") because this one is *expensive* and shouldn't be
// the LB's healthcheck endpoint.
//
// Returns 200 if all configured deps pass; 503 if any fail. Skipped checks
// (e.g. Anthropic without an API key) are reported as "skipped" and don't
// fail the probe.

const PROBE_TIMEOUT_MS = 2500;

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} probe timed out after ${ms}ms`)), ms)
    )
  ]);
}

async function probeMongo(getDbPing) {
  try {
    const ok = await withTimeout(getDbPing(), PROBE_TIMEOUT_MS, 'mongo');
    return { status: ok ? 'ok' : 'down', detail: ok ? null : 'ping returned false' };
  } catch (err) {
    return { status: 'down', detail: err.message };
  }
}

async function probeRpcs(rpcUrls) {
  const { ethers } = require('ethers');
  const entries = Object.entries(rpcUrls || {}).filter(([, url]) => Boolean(url));
  if (!entries.length) return { status: 'skipped', detail: 'no RPC URLs configured' };

  const results = await Promise.allSettled(
    entries.map(async ([chainId, url]) => {
      const provider = new ethers.JsonRpcProvider(url);
      try {
        const block = await withTimeout(provider.getBlockNumber(), PROBE_TIMEOUT_MS, `rpc:${chainId}`);
        return { chainId: Number(chainId), block: Number(block) };
      } finally {
        if (provider.destroy) provider.destroy();
      }
    })
  );

  const downChains = [];
  const okChains = [];
  results.forEach((r, idx) => {
    const chainId = entries[idx][0];
    if (r.status === 'fulfilled') okChains.push(Number(chainId));
    else downChains.push({ chainId: Number(chainId), error: r.reason && r.reason.message });
  });

  return {
    status: downChains.length === 0 ? 'ok' : okChains.length === 0 ? 'down' : 'degraded',
    detail: { ok: okChains, down: downChains }
  };
}

async function probeAnthropic(config) {
  if (!config.anthropic || !config.anthropic.apiKey) return { status: 'skipped' };
  try {
    let Anthropic;
    try {
      Anthropic = require('@anthropic-ai/sdk');
    } catch {
      return { status: 'skipped', detail: 'SDK not installed' };
    }
    const Ctor = Anthropic.default || Anthropic;
    const client = new Ctor({ apiKey: config.anthropic.apiKey });
    // Cheapest "is the key valid?" call: 1-token completion.
    await withTimeout(
      client.messages.create({
        model: config.anthropic.model || 'claude-haiku-4-5-20251001',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'ping' }]
      }),
      PROBE_TIMEOUT_MS,
      'anthropic'
    );
    return { status: 'ok' };
  } catch (err) {
    return { status: 'down', detail: err.message };
  }
}

async function probeStripe(config) {
  if (!config.stripe || !config.stripe.secretKey) return { status: 'skipped' };
  try {
    let Stripe;
    try {
      Stripe = require('stripe');
    } catch {
      return { status: 'skipped', detail: 'SDK not installed' };
    }
    const Ctor = Stripe.default || Stripe;
    const client = new Ctor(config.stripe.secretKey, { apiVersion: '2024-06-20' });
    await withTimeout(client.balance.retrieve(), PROBE_TIMEOUT_MS, 'stripe');
    return { status: 'ok' };
  } catch (err) {
    return { status: 'down', detail: err.message };
  }
}

async function probeAll({ config, getDbPing }) {
  const [mongo, rpcs, anthropic, stripe] = await Promise.all([
    probeMongo(getDbPing),
    probeRpcs(config.rpcUrls),
    probeAnthropic(config),
    probeStripe(config)
  ]);
  const components = { mongo, rpcs, anthropic, stripe };
  const anyDown = Object.values(components).some((c) => c.status === 'down');
  return { ok: !anyDown, components };
}

module.exports = { probeAll };
