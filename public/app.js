// public/app.js
import { ethers } from 'https://cdn.jsdelivr.net/npm/ethers@6.14.3/+esm';

const STORAGE_KEY = 'pulse_snapshots_v1';
const SETTINGS_KEY = 'pulse_settings_v1';
const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)');

// Curated watchlist for live lookups. Fallback to demo data on unsupported chains.
const WATCHLIST = {
  1: {
    name: 'Ethereum',
    nativeSymbol: 'ETH',
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0xA0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', decimals: 6 },
      { symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
      { symbol: 'DAI', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
      { symbol: 'WETH', address: '0xC02aaA39b223FE8D0A0E5C4F27eAD9083C756Cc2', decimals: 18 }
    ],
    spenders: [
      { label: 'Uniswap V3', address: '0xE592427A0AEce92De3Edee1F18E0157C05861564' },
      { label: 'OpenSea Seaport', address: '0x00000000006c3852cbef3e08e8df289169ede581' },
      { label: '1inch Router', address: '0x1111111254EEB25477B68fb85Ed929f73A960582' }
    ]
  },
  137: {
    name: 'Polygon',
    nativeSymbol: 'MATIC',
    tokens: [
      { symbol: 'MATIC', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', decimals: 6 },
      { symbol: 'USDT', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
      { symbol: 'DAI', address: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', decimals: 18 },
      { symbol: 'WETH', address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', decimals: 18 }
    ],
    spenders: [
      { label: 'QuickSwap', address: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff' },
      { label: 'Uniswap V3', address: '0xE592427A0AEce92De3Edee1F18E0157C05861564' },
      { label: 'Aave V3', address: '0x794a61358D6845594F94dc1DB02A252b5b4814aD' }
    ]
  },
  42161: {
    name: 'Arbitrum',
    nativeSymbol: 'ETH',
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0xff970A61A04b1cA14834A43f5dE4533eBDDB5CC8', decimals: 6 },
      { symbol: 'USDT', address: '0xfd086bc7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
      { symbol: 'DAI', address: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1', decimals: 18 },
      { symbol: 'WETH', address: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', decimals: 18 }
    ],
    spenders: [
      { label: 'Uniswap V3', address: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45' },
      { label: 'GMX', address: '0x489ee077994b6658eafa855c308275ead8097c4a' },
      { label: '1inch Router', address: '0x1111111254EEB25477B68fb85Ed929f73A960582' }
    ]
  }
};

const ERC20_ABI = [
  'function allowance(address owner,address spender) view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'event Transfer(address indexed from,address indexed to,uint256 value)'
];

const ui = {
  connectButton: document.getElementById('connectButton'),
  snapshotButton: document.getElementById('snapshotButton'),
  changesButton: document.getElementById('changesButton'),
  emailButton: document.getElementById('emailButton'),
  linkButton: document.getElementById('linkButton'),
  statusPill: document.getElementById('statusPill'),
  walletAddress: document.getElementById('walletAddress'),
  networkName: document.getElementById('networkName'),
  pulseScore: document.getElementById('pulseScore'),
  pulseTrend: document.getElementById('pulseTrend'),
  trendPill: document.getElementById('trendPill'),
  lastSnapshot: document.getElementById('lastSnapshot'),
  snapshotNote: document.getElementById('snapshotNote'),
  linkNote: document.getElementById('linkNote'),
  trendSummary: document.getElementById('trendSummary'),
  connectionsList: document.getElementById('connectionsList'),
  recurringList: document.getElementById('recurringList'),
  historyList: document.getElementById('historyList'),
  revokeLink: document.getElementById('revokeLink'),
  clearHistory: document.getElementById('clearHistory'),
  descConnections: document.getElementById('descConnections'),
  descActivity: document.getElementById('descActivity'),
  descExposure: document.getElementById('descExposure'),
  descConsistency: document.getElementById('descConsistency'),
  scoreConnections: document.getElementById('scoreConnections'),
  scoreActivity: document.getElementById('scoreActivity'),
  scoreExposure: document.getElementById('scoreExposure'),
  scoreConsistency: document.getElementById('scoreConsistency'),
  suggestions: document.getElementById('suggestionsList'),
  // Changes overlay
  changesOverlay: document.getElementById('changesOverlay'),
  closeChanges: document.getElementById('closeChanges'),
  changesTitle: document.getElementById('changesTitle'),
  changesSubtitle: document.getElementById('changesSubtitle'),
  changesConnections: document.getElementById('changesConnections'),
  changesActivity: document.getElementById('changesActivity'),
  changesExposure: document.getElementById('changesExposure'),
  changesConsistency: document.getElementById('changesConsistency')
};

let provider;
let signer;
let currentAccount;
let currentNetwork;
let settings = loadSettings();
let latestSnapshot = null;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shorten(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatMonthKey(ts) {
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = `${d.getUTCMonth() + 1}`.padStart(2, '0');
  return `${y}-${m}`;
}

function formatAmount(raw, decimals, symbol) {
  const value = Number(ethers.formatUnits(raw, decimals));
  if (!value) return `0 ${symbol}`;
  if (value < 0.01) return `<0.01 ${symbol}`;
  return `${value.toFixed(value < 10 ? 2 : 1)} ${symbol}`;
}

function setStatus(text, tone = 'info') {
  const toneMap = {
    info: { bg: 'var(--accent-soft)', fg: 'var(--accent)' },
    warn: { bg: '#fff4e5', fg: '#b86e00' },
    good: { bg: '#e6f5f0', fg: '#1ca27d' }
  };
  const palette = toneMap[tone] || toneMap.info;
  ui.statusPill.textContent = text;
  ui.statusPill.style.background = palette.bg;
  ui.statusPill.style.color = palette.fg;
}

function loadSettings() {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    return saved ? JSON.parse(saved) : { frequency: 'monthly' };
  } catch (e) {
    console.warn('Unable to load settings', e);
    return { frequency: 'monthly' };
  }
}

function saveSettings(newSettings) {
  settings = newSettings;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn('Unable to load history', e);
    return [];
  }
}

function historyForWallet(wallet) {
  if (!wallet) return [];
  const target = wallet.toLowerCase();
  return loadHistory().filter((s) => (s.wallet || '').toLowerCase() === target);
}

function saveSnapshot(snapshot) {
  const history = loadHistory();
  const next = [snapshot, ...history.filter((s) => !(s.wallet === snapshot.wallet && s.timestamp === snapshot.timestamp))];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 30)));
}

function isOlderThan(timestamp, days) {
  if (!timestamp) return true;
  const diff = Date.now() - new Date(timestamp).getTime();
  return diff > days * 24 * 60 * 60 * 1000;
}

function updateFrequencyRadios() {
  const radios = document.querySelectorAll('input[name="frequency"]');
  radios.forEach((r) => {
    r.checked = r.value === settings.frequency;
  });
}

async function ensureWallet() {
  if (!window.ethereum) {
    setStatus('Wallet not found', 'warn');
    ui.snapshotNote.textContent = 'Connect a wallet to run live snapshots. Demo data will be used otherwise.';
    return false;
  }

  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    currentAccount = ethers.getAddress(accounts[0]);
    currentNetwork = await provider.getNetwork();

    ui.walletAddress.textContent = shorten(currentAccount);
    ui.networkName.textContent = `${currentNetwork.name} (${Number(currentNetwork.chainId)})`;
    setStatus('Connected', 'good');

    if (ui.revokeLink) {
      ui.revokeLink.href = `https://revoke.cash/address/${currentAccount}?chainId=${Number(currentNetwork.chainId)}`;
    }
    return true;
  } catch (err) {
    console.error(err);
    setStatus('Connection cancelled', 'warn');
    return false;
  }
}

function describeConnections(conns) {
  if (!conns || !conns.length) return 'No active connections detected.';
  const unlimited = conns.filter((c) => c.unlimited).length;
  const total = conns.length;
  if (unlimited) {
    return `${total} active, ${unlimited} unlimited.`;
  }
  return `${total} active connections.`;
}

function describeActivity(recurring) {
  if (!recurring || !recurring.length) return 'No recurring outflows observed in the recent window.';
  return `${recurring.length} recurring pattern${recurring.length > 1 ? 's' : ''} observed.`;
}

function describeExposure(exposures) {
  const active = exposures.filter((x) => x.normalized > 0);
  if (!active.length) return 'No balances detected.';
  if (active.length < 2) return 'Highly concentrated holdings.';
  return `${active.length} assets detected; reviewing concentration.`;
}

function describeConsistency(score, delta) {
  if (delta === null) return 'No history yet.';
  if (Math.abs(delta) < 2) return 'Stable compared to the last snapshot.';
  if (delta < 0) return 'Slightly lower than the last snapshot.';
  return 'Slightly higher than the last snapshot.';
}

function computeScores({ allowances, exposures, recurring, previous }) {
  const activeAllowances = allowances.length;
  const unlimited = allowances.filter((a) => a.unlimited).length;
  let connectionsScore = clamp(100 - activeAllowances * 4 - unlimited * 8, 45, 100);
  if (!activeAllowances) connectionsScore = 96;

  const recurringPenalty = recurring.length ? Math.min(15 + recurring.length * 8, 35) : 0;
  const activityScore = clamp(98 - recurringPenalty, 45, 100);

  const activeAssets = exposures.filter((x) => x.normalized > 0);
  const diversity = activeAssets.length;
  let exposureScore = 65 + Math.min(diversity * 6, 18);
  if (diversity === 0) exposureScore = 70;
  if (diversity === 1) exposureScore -= 12;
  const topShare = (() => {
    const total = activeAssets.reduce((acc, x) => acc + x.normalized, 0);
    if (!total) return 0;
    const top = Math.max(...activeAssets.map((x) => x.normalized));
    return top / total;
  })();
  if (topShare > 0.8) exposureScore -= 10;
  exposureScore = clamp(exposureScore, 40, 100);

  let consistencyScore = 90;
  if (previous) {
    const delta = Math.abs((previous.overall || 0) - (connectionsScore + activityScore + exposureScore) / 3);
    consistencyScore = clamp(96 - delta * 1.2, 50, 100);
  }

  return {
    connections: Math.round(connectionsScore),
    activity: Math.round(activityScore),
    exposure: Math.round(exposureScore),
    consistency: Math.round(consistencyScore)
  };
}

function buildSuggestions(snapshot) {
  const suggestions = [];
  const unlimited = snapshot.connections.filter((c) => c.unlimited);
  if (unlimited.length) {
    suggestions.push({
      title: 'Tighten unlimited connections',
      detail: `Found ${unlimited.length} unlimited connection${unlimited.length > 1 ? 's' : ''}. Consider revoking or reducing scope.`,
      tone: 'warn'
    });
  }

  if (snapshot.recurring.length) {
    suggestions.push({
      title: 'Review recurring outflows',
      detail: snapshot.recurring.map((r) => `${r.label} (${r.displayAmount})`).join(', '),
      tone: 'info'
    });
  }

  const activeAssets = snapshot.exposures.filter((x) => x.normalized > 0);
  if (activeAssets.length <= 1) {
    suggestions.push({
      title: 'Balance exposure',
      detail: 'Holdings are concentrated in a single asset. Consider spreading into a stable asset for balance.',
      tone: 'info'
    });
  }

  if (settings.frequency === 'manual') {
    suggestions.push({
      title: 'Enable monthly check-ins',
      detail: 'Monthly snapshots build a trendline automatically. You can switch anytime.',
      tone: 'info'
    });
  }

  return suggestions.length ? suggestions : [{ title: 'All clear', detail: 'No immediate cleanups suggested.', tone: 'good' }];
}

async function collectAllowances(spec, owner) {
  const results = [];
  for (const token of spec.tokens) {
    if (token.native) continue; // native assets do not have approvals
    const contract = new ethers.Contract(token.address, ERC20_ABI, provider);
    for (const spender of spec.spenders) {
      try {
        const allowance = await contract.allowance(owner, spender.address);
        if (allowance > 0n) {
          const unlimited = allowance > ethers.parseUnits('100000000', token.decimals);
          results.push({
            token: token.symbol,
            tokenAddress: token.address,
            spender: spender.label,
            spenderAddress: spender.address,
            amount: allowance.toString(),
            decimals: token.decimals,
            unlimited
          });
        }
      } catch (e) {
        console.warn('allowance failed', token.symbol, spender.label, e);
      }
    }
  }
  return results;
}

async function collectBalances(spec, owner) {
  const exposures = [];
  // native balance
  try {
    const nativeBal = await provider.getBalance(owner);
    exposures.push({
      token: spec.nativeSymbol || 'ETH',
      symbol: spec.nativeSymbol || 'ETH',
      amount: nativeBal.toString(),
      decimals: 18,
      normalized: Number(ethers.formatUnits(nativeBal, 18)),
      native: true
    });
  } catch (e) {
    console.warn('native balance failed', e);
  }

  for (const token of spec.tokens) {
    if (token.native) continue;
    try {
      const contract = new ethers.Contract(token.address, ERC20_ABI, provider);
      const bal = await contract.balanceOf(owner);
      const normalized = Number(ethers.formatUnits(bal, token.decimals));
      exposures.push({
        token: token.symbol,
        symbol: token.symbol,
        amount: bal.toString(),
        decimals: token.decimals,
        normalized,
        native: false
      });
    } catch (e) {
      console.warn('token balance failed', token.symbol, e);
    }
  }
  return exposures;
}

async function detectRecurring(spec, owner) {
  const findings = [];
  const latestBlock = Number(await provider.getBlockNumber());
  const fromBlock = Math.max(latestBlock - 8000, 0); // small window to stay light

  for (const token of spec.tokens) {
    if (token.native) continue;
    try {
      const filter = {
        address: token.address,
        fromBlock,
        toBlock: latestBlock,
        topics: [TRANSFER_TOPIC, ethers.zeroPadValue(owner, 32)]
      };
      const logs = await provider.getLogs(filter);
      if (!logs.length) continue;
      const amounts = logs.map((log) => BigInt(log.data));
      const buckets = {};
      for (const amt of amounts) {
        const normalized = Number(ethers.formatUnits(amt, token.decimals));
        const rounded = normalized.toFixed(2);
        buckets[rounded] = (buckets[rounded] || 0) + 1;
      }
      const recurringAmounts = Object.entries(buckets).filter(([, count]) => count >= 3);
      for (const [rounded, count] of recurringAmounts) {
        findings.push({
          token: token.symbol,
          label: `${token.symbol} outflow`,
          count,
          displayAmount: `${rounded} ${token.symbol}`,
          confidence: clamp(0.5 + count * 0.08, 0.5, 0.95)
        });
      }
    } catch (e) {
      console.warn('recurring scan failed', token.symbol, e);
    }
  }
  return findings;
}

function buildDemoSnapshot(wallet, networkName = 'Demo') {
  const categories = { connections: 82, activity: 78, exposure: 80, consistency: 88 };
  const overall = Math.round((categories.connections + categories.activity + categories.exposure + categories.consistency) / 4);
  const now = new Date();
  return {
    wallet,
    networkName,
    chainId: 0,
    timestamp: now.toISOString(),
    overall,
    categories,
    mode: 'demo',
    connections: [
      { token: 'USDC', spender: 'Seaport', spenderAddress: '0x000...6581', amount: ethers.parseUnits('1200', 6).toString(), decimals: 6, unlimited: false },
      { token: 'USDC', spender: '1inch', spenderAddress: '0x111...0582', amount: ethers.parseUnits('99999999', 6).toString(), decimals: 6, unlimited: true }
    ],
    recurring: [
      { token: 'USDC', label: 'Weekly subscription', displayAmount: '6.20 USDC', count: 4, confidence: 0.82 }
    ],
    exposures: [
      { token: 'ETH', symbol: 'ETH', amount: ethers.parseUnits('1.8', 18).toString(), decimals: 18, normalized: 1.8, native: true },
      { token: 'USDC', symbol: 'USDC', amount: ethers.parseUnits('1200', 6).toString(), decimals: 6, normalized: 1200 }
    ]
  };
}

function renderConnections(connections) {
  if (!connections.length) {
    ui.connectionsList.classList.add('empty');
    ui.connectionsList.textContent = 'No active connections detected.';
    return;
  }
  ui.connectionsList.classList.remove('empty');
  ui.connectionsList.innerHTML = '';
  connections.forEach((c) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    const title = document.createElement('div');
    title.innerHTML = `<div class="list-title">${c.spender}</div><div class="list-sub">${c.token}</div>`;
    const allowance = document.createElement('div');
    const unlimited = c.unlimited ? 'Unlimited' : formatAmount(BigInt(c.amount), c.decimals, c.token);
    allowance.innerHTML = `<div class="list-title">${unlimited}</div><div class="list-sub">Allowance</div>`;
    const tag = document.createElement('div');
    const tone = c.unlimited ? 'danger' : 'warn';
    tag.innerHTML = `<span class="tag ${tone}">${c.unlimited ? 'Unlimited' : 'Active'}</span>`;

    row.appendChild(title);
    row.appendChild(allowance);
    row.appendChild(tag);
    ui.connectionsList.appendChild(row);
  });
}

function renderRecurring(recurring) {
  if (!recurring.length) {
    ui.recurringList.classList.add('empty');
    ui.recurringList.textContent = 'No recurring patterns detected in the recent window.';
    return;
  }
  ui.recurringList.classList.remove('empty');
  ui.recurringList.innerHTML = '';
  recurring.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    const title = document.createElement('div');
    title.innerHTML = `<div class="list-title">${r.label}</div><div class="list-sub">${r.token}</div>`;
    const amt = document.createElement('div');
    amt.innerHTML = `<div class="list-title">${r.displayAmount}</div><div class="list-sub">${r.count} occurrences</div>`;
    const tag = document.createElement('div');
    const tone = r.confidence > 0.8 ? 'warn' : 'good';
    tag.innerHTML = `<span class="tag ${tone}">Confidence ${(r.confidence * 100).toFixed(0)}%</span>`;
    row.appendChild(title);
    row.appendChild(amt);
    row.appendChild(tag);
    ui.recurringList.appendChild(row);
  });
}

function renderHistory(history, wallet) {
  if (!history.length) {
    ui.historyList.classList.add('empty');
    ui.historyList.textContent = 'No history yet.';
    return;
  }
  ui.historyList.classList.remove('empty');
  ui.historyList.innerHTML = '';
  history.slice(0, 8).forEach((snap, idx) => {
    const prev = history[idx + 1];
    const delta = prev ? snap.overall - prev.overall : null;
    const row = document.createElement('div');
    row.className = 'history-item';
    const label = document.createElement('div');
    label.innerHTML = `<div class="list-title">Pulse ${snap.overall}</div><div class="list-sub">${formatDate(snap.timestamp)}</div>`;
    const meta = document.createElement('div');
    meta.className = 'history-meta';
    if (delta !== null) {
      meta.textContent = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} vs prior`;
    } else {
      meta.textContent = snap.mode === 'demo' ? 'Demo snapshot' : 'Baseline';
    }
    row.appendChild(label);
    row.appendChild(meta);
    ui.historyList.appendChild(row);
  });
}

function renderSuggestions(list) {
  if (!ui.suggestions) return;
  if (!list.length) {
    ui.suggestions.classList.add('empty');
    ui.suggestions.textContent = 'No suggestions right now.';
    return;
  }
  ui.suggestions.classList.remove('empty');
  ui.suggestions.innerHTML = '';
  list.forEach((s) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    const title = document.createElement('div');
    title.innerHTML = `<div class="list-title">${s.title}</div><div class="list-sub">${s.detail}</div>`;
    const badge = document.createElement('div');
    const tone = s.tone === 'warn' ? 'warn' : s.tone === 'good' ? 'good' : 'warn';
    badge.innerHTML = `<span class="tag ${tone}">${s.tone === 'good' ? 'Clear' : 'Action'}</span>`;
    row.appendChild(title);
    row.appendChild(badge);
    ui.suggestions.appendChild(row);
  });
}

function renderSnapshot(snapshot, previous) {
  ui.pulseScore.textContent = snapshot.overall ?? '--';
  const delta = previous ? snapshot.overall - previous.overall : null;
  if (delta === null) {
    ui.pulseTrend.textContent = 'Baseline established';
    ui.trendPill.textContent = snapshot.mode === 'demo' ? 'Demo' : 'New';
  } else {
    const arrow = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
    ui.pulseTrend.textContent = `${arrow} ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} vs last snapshot`;
    ui.trendPill.textContent = delta >= 0 ? 'Steady' : 'Softer';
  }

  ui.lastSnapshot.textContent = formatDate(snapshot.timestamp);
  ui.snapshotNote.textContent = snapshot.mode === 'demo' ? 'Using demo data. Connect to run a live snapshot.' : 'Snapshot stored locally.';
  ui.trendSummary.textContent = delta === null ? 'First reading' : `Change: ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`;

  ui.scoreConnections.textContent = snapshot.categories.connections;
  ui.scoreActivity.textContent = snapshot.categories.activity;
  ui.scoreExposure.textContent = snapshot.categories.exposure;
  ui.scoreConsistency.textContent = snapshot.categories.consistency;

  ui.descConnections.textContent = describeConnections(snapshot.connections);
  ui.descActivity.textContent = describeActivity(snapshot.recurring);
  ui.descExposure.textContent = describeExposure(snapshot.exposures);
  ui.descConsistency.textContent = describeConsistency(snapshot.categories.consistency, delta);

  renderConnections(snapshot.connections);
  renderRecurring(snapshot.recurring);
  renderHistory(historyForWallet(snapshot.wallet), snapshot.wallet);
  renderSuggestions(buildSuggestions(snapshot));
  latestSnapshot = snapshot;
}

function deriveChanges(snapshot, previous) {
  const changes = { connections: [], activity: [], exposure: [], consistency: [] };
  const delta = previous ? snapshot.overall - previous.overall : null;

  if (!previous) {
    changes.connections.push('Baseline established — first snapshot.');
    changes.activity.push('Baseline established — first snapshot.');
    changes.exposure.push('Baseline established — first snapshot.');
    changes.consistency.push('Baseline established — first snapshot.');
    return { delta, changes };
  }

  const newConnections = snapshot.connections.length - previous.connections.length;
  const newUnlimited = snapshot.connections.filter((c) => c.unlimited).length - previous.connections.filter((c) => c.unlimited).length;
  if (newConnections > 0) changes.connections.push(`New connections: ${newConnections}.`);
  if (newConnections < 0) changes.connections.push(`Connections reduced by ${Math.abs(newConnections)}.`);
  if (newUnlimited > 0) changes.connections.push(`Unlimited connections increased by ${newUnlimited}.`);
  if (!changes.connections.length) changes.connections.push('Connections remained steady.');

  const newRecurring = snapshot.recurring.length - previous.recurring.length;
  if (newRecurring > 0) changes.activity.push(`Recurring activity detected (${snapshot.recurring.length}).`);
  else changes.activity.push('No new recurring activity noted.');

  const assetsNow = snapshot.exposures.filter((x) => x.normalized > 0).length;
  const assetsPrev = previous.exposures ? previous.exposures.filter((x) => x.normalized > 0).length : 0;
  if (assetsNow > assetsPrev) changes.exposure.push('Holdings are slightly more diverse.');
  if (assetsNow < assetsPrev) changes.exposure.push('Holdings are more concentrated than before.');
  if (!changes.exposure.length) changes.exposure.push('Exposure is similar to last snapshot.');

  if (delta !== null) {
    if (Math.abs(delta) < 1) changes.consistency.push('Pulse is steady month over month.');
    else if (delta < 0) changes.consistency.push(`Pulse softened by ${Math.abs(delta).toFixed(1)} vs last month.`);
    else changes.consistency.push(`Pulse improved by ${delta.toFixed(1)} vs last month.`);
  }

  return { delta, changes };
}

function renderChangeList(node, items, emptyText) {
  if (!node) return;
  if (!items || !items.length) {
    node.classList.add('empty');
    node.textContent = emptyText;
    return;
  }
  node.classList.remove('empty');
  node.innerHTML = '';
  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    row.innerHTML = `<div class="list-title">${item}</div>`;
    node.appendChild(row);
  });
}

function openChangesView(snapshot, previous) {
  if (!snapshot) {
    ui.linkNote.textContent = 'Run a snapshot first.';
    return;
  }
  const { delta, changes } = deriveChanges(snapshot, previous);
  ui.changesTitle.textContent = `Pulse ${snapshot.overall ?? '--'}`;
  ui.changesSubtitle.textContent = `Compared to ${previous ? formatDate(previous.timestamp) : 'baseline'}.`;

  renderChangeList(ui.changesConnections, changes.connections, 'No changes noted.');
  renderChangeList(ui.changesActivity, changes.activity, 'No changes noted.');
  renderChangeList(ui.changesExposure, changes.exposure, 'No changes noted.');
  renderChangeList(ui.changesConsistency, changes.consistency, 'No changes noted.');

  ui.changesOverlay.classList.remove('hidden');
}

function hideChangesView() {
  ui.changesOverlay.classList.add('hidden');
}

function buildDeepLink(snapshot) {
  const month = formatMonthKey(snapshot.timestamp);
  const wallet = snapshot.wallet || 'demo';
  return `${window.location.origin}${window.location.pathname}#changes-${wallet}-${month}`;
}

function buildEmailContent(snapshot, previous) {
  const { delta, changes } = deriveChanges(snapshot, previous);
  const subject = 'Your Pulse check-in';
  const deltaText = delta === null ? 'Baseline established this month.' : delta === 0 ? 'Pulse is stable.' : `Pulse ${delta > 0 ? 'improved' : 'softened'} by ${Math.abs(delta).toFixed(1)}.`;
  const link = buildDeepLink(snapshot);

  const lines = [];
  lines.push(`Pulse: ${snapshot.overall ?? '--'}`);
  lines.push(deltaText);
  lines.push('');
  lines.push('What changed');
  changes.connections.forEach((c) => lines.push(`• ${c}`));
  if (changes.activity.length) changes.activity.forEach((c) => lines.push(`• ${c}`));
  lines.push('');
  lines.push('View changes:');
  lines.push(link);

  return { subject, body: lines.join('\n') };
}

function handleDeepLink() {
  const hash = window.location.hash || '';
  const match = hash.match(/#changes-([0-9a-zA-ZxX]+)-([0-9]{4}-[0-9]{2})/);
  if (!match) return;
  const wallet = match[1];
  const month = match[2];
  const history = historyForWallet(wallet);
  const target = history.find((s) => formatMonthKey(s.timestamp) === month) || history[0];
  if (target) {
    const prev = history.find((s) => new Date(s.timestamp) < new Date(target.timestamp));
    openChangesView(target, prev);
  }
}

async function runSnapshot(trigger = 'manual') {
  const ready = await ensureWallet();
  let snap;
  let previous = null;

  if (!ready) {
    snap = buildDemoSnapshot('0xDEMO');
    renderSnapshot(snap, null);
    return;
  }

  const networkId = Number(currentNetwork.chainId);
  const spec = WATCHLIST[networkId];
  const existing = historyForWallet(currentAccount);
  previous = existing[0];

  if (!spec) {
    snap = buildDemoSnapshot(currentAccount, currentNetwork.name);
    saveSnapshot({ ...snap, wallet: currentAccount });
    renderSnapshot(snap, previous);
    return;
  }

  ui.snapshotNote.textContent = 'Running snapshot...';

  const [allowances, exposures, recurring] = await Promise.all([
    collectAllowances(spec, currentAccount),
    collectBalances(spec, currentAccount),
    detectRecurring(spec, currentAccount)
  ]);

  const categories = computeScores({ allowances, exposures, recurring, previous });
  const overall = Math.round((categories.connections + categories.activity + categories.exposure + categories.consistency) / 4);

  snap = {
    wallet: currentAccount,
    networkName: spec.name,
    chainId: networkId,
    timestamp: new Date().toISOString(),
    overall,
    categories,
    mode: trigger,
    connections: allowances,
    recurring,
    exposures
  };

  saveSnapshot(snap);
  renderSnapshot(snap, previous);
}

function initUI() {
  updateFrequencyRadios();

  document.querySelectorAll('input[name="frequency"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      saveSettings({ frequency: e.target.value });
    });
  });

  ui.connectButton.addEventListener('click', async () => {
    const ok = await ensureWallet();
    if (ok) {
      const hist = historyForWallet(currentAccount);
      if (hist.length) {
        renderSnapshot(hist[0], hist[1]);
      }
      if (settings.frequency === 'monthly') {
        const last = hist[0];
        if (!last || isOlderThan(last.timestamp, 28)) {
          runSnapshot('auto');
        }
      }
    }
  });

  ui.snapshotButton.addEventListener('click', () => runSnapshot('manual'));

  if (ui.changesButton) {
    ui.changesButton.addEventListener('click', () => {
      const history = historyForWallet(currentAccount || (latestSnapshot && latestSnapshot.wallet));
      const target = latestSnapshot || history[0];
      openChangesView(target, history[1]);
    });
  }

  if (ui.emailButton) {
    ui.emailButton.addEventListener('click', () => {
      const history = historyForWallet(currentAccount || (latestSnapshot && latestSnapshot.wallet));
      const target = latestSnapshot || history[0];
      const prev = history[1];
      if (!target) {
        ui.linkNote.textContent = 'Run a snapshot first.';
        return;
      }
      const email = buildEmailContent(target, prev);
      const mailto = `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(email.body)}`;
      window.open(mailto, '_blank');
      ui.linkNote.textContent = 'Draft email opened in your client.';
    });
  }

  if (ui.linkButton) {
    ui.linkButton.addEventListener('click', () => {
      const history = historyForWallet(currentAccount || (latestSnapshot && latestSnapshot.wallet));
      const target = latestSnapshot || history[0];
      if (!target) {
        ui.linkNote.textContent = 'Run a snapshot first.';
        return;
      }
      const link = buildDeepLink(target);
      navigator.clipboard?.writeText(link);
      ui.linkNote.textContent = 'Deep link copied.';
    });
  }

  if (ui.closeChanges) {
    ui.closeChanges.addEventListener('click', hideChangesView);
  }
  if (ui.changesOverlay) {
    ui.changesOverlay.addEventListener('click', (e) => {
      if (e.target === ui.changesOverlay || e.target.classList.contains('overlay-backdrop')) hideChangesView();
    });
  }

  if (ui.clearHistory) {
    ui.clearHistory.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      ui.historyList.classList.add('empty');
      ui.historyList.textContent = 'History cleared.';
    });
  }

  // Render most recent snapshot if present
  const existing = loadHistory();
  if (existing.length) {
    renderSnapshot(existing[0], existing[1]);
  }

  handleDeepLink();
  window.addEventListener('hashchange', handleDeepLink);
}

initUI();
