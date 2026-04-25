const defaultConfig = require('./config');

function heuristicNarrative(snapshot, previous) {
  if (!snapshot) return 'No snapshot available.';
  const parts = [];

  if (!previous) {
    parts.push('Baseline established — Pulse will build perspective as more snapshots arrive.');
  } else {
    const delta = snapshot.overall - previous.overall;
    if (Math.abs(delta) < 1) parts.push('Pulse remained steady this month.');
    else if (delta > 0) parts.push(`Pulse improved by ${delta.toFixed(1)} since last month.`);
    else parts.push(`Pulse softened by ${Math.abs(delta).toFixed(1)} since last month.`);
  }

  const unlimited = (snapshot.connections || []).filter((c) => c.unlimited).length;
  const total = (snapshot.connections || []).length;
  if (total) {
    parts.push(
      `${total} active connection${total > 1 ? 's' : ''}${unlimited ? `, ${unlimited} unlimited` : ''}.`
    );
  } else {
    parts.push('No active token approvals detected.');
  }

  const subs = (snapshot.recurring || []).filter((r) => r.classification === 'subscription');
  if (subs.length) {
    const labels = subs.slice(0, 3).map((s) => s.counterpartyLabel || s.label).join(', ');
    parts.push(`Subscription-like outflows: ${labels}.`);
  }

  const active = (snapshot.exposures || []).filter((x) => x.normalized > 0);
  if (active.length <= 1) parts.push('Holdings concentrated in a single asset.');
  else parts.push(`${active.length} assets held.`);

  return parts.join(' ');
}

function summarizeSnapshotForPrompt(snapshot) {
  return {
    network: snapshot.networkName,
    overall: snapshot.overall,
    categories: snapshot.categories,
    connections: (snapshot.connections || []).slice(0, 8).map((c) => ({
      token: c.token,
      spender: c.spender,
      unlimited: c.unlimited
    })),
    recurring: (snapshot.recurring || []).slice(0, 6).map((r) => ({
      label: r.label,
      counterparty: r.counterpartyLabel,
      cadence: r.cadence,
      classification: r.classification,
      count: r.count,
      displayAmount: r.displayAmount
    })),
    exposures: (snapshot.exposures || [])
      .filter((e) => e.normalized > 0)
      .slice(0, 6)
      .map((e) => ({ symbol: e.symbol, amount: Number(e.normalized.toFixed(4)) }))
  };
}

function createNarrativeService(deps = {}) {
  const config = deps.config || defaultConfig;
  const logger = deps.logger || console;

  const anthropicConfig = config.anthropic || {};
  let client = deps.client || null;
  function getClient() {
    if (client) return client;
    if (!anthropicConfig.apiKey) return null;
    try {
      const Anthropic = require('@anthropic-ai/sdk');
      const Ctor = Anthropic.default || Anthropic;
      client = new Ctor({ apiKey: anthropicConfig.apiKey });
      return client;
    } catch (err) {
      logger.warn && logger.warn('Anthropic SDK unavailable:', err.message);
      return null;
    }
  }

  async function generate({ snapshot, previous }) {
    const fallback = heuristicNarrative(snapshot, previous);
    const active = getClient();
    if (!active) return { text: fallback, source: 'heuristic' };

    const payload = {
      current: summarizeSnapshotForPrompt(snapshot),
      previous: previous ? summarizeSnapshotForPrompt(previous) : null
    };

    try {
      const response = await active.messages.create({
        model: anthropicConfig.model || 'claude-haiku-4-5-20251001',
        max_tokens: 280,
        system:
          'You are Pulse, a concise wallet-wellness analyst. Given a wallet snapshot and its prior snapshot, write a 2-3 sentence summary (<= 80 words) for the wallet owner. Focus on what changed month-over-month and highlight the single most important cleanup. Plain prose, no bullet points, no hedging, no disclaimers, no emoji.',
        messages: [
          {
            role: 'user',
            content: `Summarize this Pulse snapshot. JSON follows.\n\n${JSON.stringify(payload)}`
          }
        ]
      });
      const text = (response.content || [])
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim();
      if (!text) return { text: fallback, source: 'heuristic' };
      return { text, source: 'claude', model: anthropicConfig.model || null };
    } catch (err) {
      logger.warn && logger.warn('Claude narrative failed, using heuristic:', err.message);
      return { text: fallback, source: 'heuristic' };
    }
  }

  return { generate, heuristic: heuristicNarrative };
}

module.exports = { createNarrativeService, heuristicNarrative };
