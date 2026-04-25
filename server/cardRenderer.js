function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function scoreTone(score) {
  if (score >= 85) return { band: 'Strong', color: '#1ca27d' };
  if (score >= 70) return { band: 'Steady', color: '#2f6bff' };
  if (score >= 55) return { band: 'Mixed', color: '#b86e00' };
  return { band: 'Needs work', color: '#c2453a' };
}

function formatMonth(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function shortWallet(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function renderCardSvg(snapshot, previous) {
  const overall = snapshot && typeof snapshot.overall === 'number' ? snapshot.overall : 0;
  const tone = scoreTone(overall);
  const delta = previous && typeof previous.overall === 'number' ? overall - previous.overall : null;
  const deltaText =
    delta === null ? 'Baseline' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} vs last month`;
  const deltaColor = delta === null ? '#6b7280' : delta >= 0 ? '#1ca27d' : '#c2453a';
  const categories = snapshot.categories || {};
  const network = snapshot.networkName || 'Unknown';
  const wallet = shortWallet(snapshot.wallet || snapshot.walletId || '');
  const month = formatMonth(snapshot.timestamp || Date.now());
  const connectionsLine = (() => {
    const conns = snapshot.connections || [];
    if (!conns.length) return 'No active approvals';
    const unlimited = conns.filter((c) => c.unlimited).length;
    return unlimited
      ? `${conns.length} approvals · ${unlimited} unlimited`
      : `${conns.length} approvals`;
  })();
  const recurringLine = (() => {
    const subs = (snapshot.recurring || []).filter((r) => r.classification === 'subscription');
    if (subs.length) return `${subs.length} subscription-like outflow${subs.length > 1 ? 's' : ''}`;
    if (snapshot.recurring && snapshot.recurring.length) return `${snapshot.recurring.length} recurring patterns`;
    return 'No recurring outflows detected';
  })();
  const assetsLine = (() => {
    const active = (snapshot.exposures || []).filter((e) => e.normalized > 0);
    if (!active.length) return 'No balances';
    return `${active.length} asset${active.length > 1 ? 's' : ''} held`;
  })();

  const categoryItems = [
    { label: 'Connections', score: categories.connections },
    { label: 'Activity', score: categories.activity },
    { label: 'Exposure', score: categories.exposure },
    { label: 'Consistency', score: categories.consistency }
  ];

  const categoryPills = categoryItems
    .map((item, idx) => {
      const x = 64 + idx * 270;
      const val = typeof item.score === 'number' ? item.score : '--';
      return `
      <g transform="translate(${x},470)">
        <rect width="240" height="84" rx="14" fill="#ffffff" stroke="#e4e6ef"/>
        <text x="20" y="34" font-size="16" fill="#6b7280" font-family="Manrope, sans-serif" font-weight="500">${escapeXml(item.label)}</text>
        <text x="20" y="66" font-size="30" fill="#1b1f2a" font-family="Manrope, sans-serif" font-weight="700">${escapeXml(val)}</text>
      </g>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f7f8fc"/>
      <stop offset="100%" stop-color="#eef1f9"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g font-family="Manrope, 'Helvetica Neue', Arial, sans-serif">
    <text x="64" y="90" font-size="28" fill="#1b1f2a" font-weight="700">Pulse</text>
    <text x="64" y="120" font-size="16" fill="#6b7280" font-weight="500">Wallet wellness · ${escapeXml(month)}</text>

    <g transform="translate(64,170)">
      <text font-size="18" fill="#6b7280" font-weight="500">Pulse score</text>
      <text y="170" font-size="220" font-weight="700" fill="${tone.color}">${escapeXml(overall)}</text>
      <text y="220" font-size="22" font-weight="600" fill="${tone.color}">${escapeXml(tone.band)}</text>
      <text y="250" font-size="18" font-weight="500" fill="${deltaColor}">${escapeXml(deltaText)}</text>
    </g>

    <g transform="translate(680,200)">
      <rect width="456" height="220" rx="18" fill="#ffffff" stroke="#e4e6ef"/>
      <text x="24" y="44" font-size="16" fill="#6b7280" font-weight="500">Wallet</text>
      <text x="24" y="74" font-size="22" fill="#1b1f2a" font-weight="600">${escapeXml(wallet || '—')}</text>
      <text x="24" y="110" font-size="16" fill="#6b7280" font-weight="500">Network</text>
      <text x="24" y="140" font-size="22" fill="#1b1f2a" font-weight="600">${escapeXml(network)}</text>
      <line x1="24" y1="160" x2="432" y2="160" stroke="#e4e6ef"/>
      <text x="24" y="184" font-size="15" fill="#1b1f2a" font-weight="500">${escapeXml(connectionsLine)}</text>
      <text x="24" y="204" font-size="15" fill="#1b1f2a" font-weight="500">${escapeXml(recurringLine)}</text>
    </g>

    ${categoryPills}

    <text x="64" y="596" font-size="14" fill="#6b7280" font-weight="500">${escapeXml(assetsLine)} · pulse.app</text>
  </g>
</svg>`;
}

module.exports = { renderCardSvg };
