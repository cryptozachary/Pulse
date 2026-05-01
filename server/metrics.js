// Tiny Prometheus-compatible metrics. Hand-rolled so we don't ship a
// `prom-client` dep just to expose half a dozen counters.
//
// Use:
//   const m = createMetrics();
//   m.inc('http_requests_total', { method: 'GET', status: 200 });
//   m.observeMs('http_request_duration_ms', 47, { route: '/health' });
//   const text = m.expose();   // → text/plain; version=0.0.4
//
// We only support counters and a flat histogram (sum + count + bucket).
// That's enough for snapshots/day, narratives/day, http throughput.

function labelKey(labels = {}) {
  const keys = Object.keys(labels).sort();
  return keys.map((k) => `${k}="${String(labels[k]).replace(/[\\"\n]/g, '_')}"`).join(',');
}

function createMetrics() {
  const counters = new Map(); // name -> Map<labelKey, { labels, value }>
  const histograms = new Map(); // name -> { sum, count, buckets: Map<labelKey, { labels, le: { '50': n, ... } }> }

  function inc(name, labels = {}, by = 1) {
    if (!counters.has(name)) counters.set(name, new Map());
    const bucket = counters.get(name);
    const key = labelKey(labels);
    const existing = bucket.get(key);
    if (existing) existing.value += by;
    else bucket.set(key, { labels, value: by });
  }

  function set(name, value, labels = {}) {
    if (!counters.has(name)) counters.set(name, new Map());
    counters.get(name).set(labelKey(labels), { labels, value });
  }

  function observeMs(name, ms, labels = {}) {
    if (!histograms.has(name)) histograms.set(name, { entries: new Map() });
    const hist = histograms.get(name);
    const key = labelKey(labels);
    let entry = hist.entries.get(key);
    if (!entry) {
      entry = {
        labels,
        sum: 0,
        count: 0,
        // simple p50/p95/p99 trackers using a tiny reservoir
        samples: []
      };
      hist.entries.set(key, entry);
    }
    entry.sum += ms;
    entry.count += 1;
    if (entry.samples.length < 1024) entry.samples.push(ms);
    else entry.samples[Math.floor(Math.random() * entry.samples.length)] = ms;
  }

  function quantile(samples, q) {
    if (!samples.length) return 0;
    const sorted = [...samples].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
    return sorted[idx];
  }

  function formatLabels(labels) {
    const lk = labelKey(labels);
    return lk ? `{${lk}}` : '';
  }

  function expose() {
    const lines = [];
    for (const [name, bucket] of counters) {
      lines.push(`# TYPE ${name} counter`);
      for (const { labels, value } of bucket.values()) {
        lines.push(`${name}${formatLabels(labels)} ${value}`);
      }
    }
    for (const [name, hist] of histograms) {
      lines.push(`# TYPE ${name} summary`);
      for (const entry of hist.entries.values()) {
        const base = formatLabels(entry.labels);
        const stripped = base.endsWith('}') ? base.slice(0, -1) : '';
        const withQ = (q) => (stripped ? `${stripped},quantile="${q}"}` : `{quantile="${q}"}`);
        lines.push(`${name}${withQ('0.5')} ${quantile(entry.samples, 0.5)}`);
        lines.push(`${name}${withQ('0.95')} ${quantile(entry.samples, 0.95)}`);
        lines.push(`${name}${withQ('0.99')} ${quantile(entry.samples, 0.99)}`);
        lines.push(`${name}_sum${base} ${entry.sum}`);
        lines.push(`${name}_count${base} ${entry.count}`);
      }
    }
    return lines.join('\n') + '\n';
  }

  return { inc, set, observeMs, expose };
}

module.exports = { createMetrics };
