// public/app.js
// Self-hosted ethers — see scripts/vendor-frontend-deps.js. We deliberately
// don't import from a CDN so a compromised CDN can't inject signing logic.
import { ethers } from '/vendor/ethers.esm.js';

const STORAGE_KEY = 'pulse_snapshots_v1';
const SETTINGS_KEY = 'pulse_settings_v1';
const PLAN_KEY = 'pulse_plan_v1';
const API_BASE = window.PULSE_API_URL || '';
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
      { symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
      { symbol: 'USDT', address: '0xfd086bc7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
      { symbol: 'DAI', address: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1', decimals: 18 },
      { symbol: 'WETH', address: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', decimals: 18 }
    ],
    spenders: [
      { label: 'Uniswap V3', address: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45' },
      { label: 'GMX', address: '0x489ee077994b6658eafa855c308275ead8097c4a' },
      { label: '1inch Router', address: '0x1111111254EEB25477B68fb85Ed929f73A960582' }
    ]
  },
  10: {
    name: 'Optimism',
    nativeSymbol: 'ETH',
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
      { symbol: 'USDT', address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6 },
      { symbol: 'DAI', address: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', decimals: 18 },
      { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 }
    ],
    spenders: [
      { label: 'Uniswap V3', address: '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45' },
      { label: 'Aave V3', address: '0x794a61358D6845594F94dc1DB02A252b5b4814aD' },
      { label: '1inch Router', address: '0x1111111254EEB25477B68fb85Ed929f73A960582' }
    ]
  },
  324: {
    name: 'zkSync Era',
    nativeSymbol: 'ETH',
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'WETH', address: '0x5AEa5775959fBC2557Cc8789bC1bf90A239D9a91', decimals: 18 }
    ],
    spenders: [
      { label: '1inch Router', address: '0x1111111254EEB25477B68fb85Ed929f73A960582' }
    ]
  },
  8453: {
    name: 'Base',
    nativeSymbol: 'ETH',
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
      { symbol: 'DAI', address: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', decimals: 18 },
      { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 }
    ],
    spenders: [
      { label: 'Uniswap V3', address: '0x2626664c2603336E57B271c5C0b26F421741e481' },
      { label: 'Aerodrome', address: '0xBA77Ef812FAAD1361794dc9c09e1afc70d17BcB1' },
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
  shareCardButton: document.getElementById('shareCardButton'),
  shareFrameButton: document.getElementById('shareFrameButton'),
  upgradeButton: document.getElementById('upgradeButton'),
  managePlanButton: document.getElementById('managePlanButton'),
  emailInput: document.getElementById('emailInput'),
  saveEmailButton: document.getElementById('saveEmailButton'),
  remindersToggle: document.getElementById('remindersToggle'),
  emailStatus: document.getElementById('emailStatus'),
  statusPill: document.getElementById('statusPill'),
  walletAddress: document.getElementById('walletAddress'),
  networkName: document.getElementById('networkName'),
  planPill: document.getElementById('planPill'),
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
  narrativeBadge: document.getElementById('narrativeBadge'),
  narrativeText: document.getElementById('narrativeText'),
  deepDiveBadge: document.getElementById('deepDiveBadge'),
  deepDiveList: document.getElementById('deepDiveList'),
  descConnections: document.getElementById('descConnections'),
  descActivity: document.getElementById('descActivity'),
  descExposure: document.getElementById('descExposure'),
  descConsistency: document.getElementById('descConsistency'),
  scoreConnections: document.getElementById('scoreConnections'),
  scoreActivity: document.getElementById('scoreActivity'),
  scoreExposure: document.getElementById('scoreExposure'),
  scoreConsistency: document.getElementById('scoreConsistency'),
  suggestions: document.getElementById('suggestionsList'),
  simulationSummary: document.getElementById('simulationSummary'),
  simulatedScore: document.getElementById('simulatedScore'),
  watchlistList: document.getElementById('watchlistList'),
  watchlistBadge: document.getElementById('watchlistBadge'),
  watchlistAddressInput: document.getElementById('watchlistAddressInput'),
  watchlistLabelInput: document.getElementById('watchlistLabelInput'),
  watchlistAddButton: document.getElementById('watchlistAddButton'),
  watchlistNote: document.getElementById('watchlistNote'),
  alertsToggle: document.getElementById('alertsToggle'),
  alertsStatus: document.getElementById('alertsStatus'),
  deleteAccountButton: document.getElementById('deleteAccountButton'),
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
let plan = loadPlan();
let apiAvailable = false;
let authenticatedWallet = null;
let currentWalletProfile = null;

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

function setWalletAddressDisplay(address) {
  if (!ui.walletAddress) return;
  if (!address) {
    ui.walletAddress.textContent = 'Not connected';
    ui.walletAddress.removeAttribute('title');
    ui.walletAddress.classList.remove('copyable');
    ui.walletAddress.dataset.address = '';
    return;
  }
  ui.walletAddress.textContent = shorten(address);
  ui.walletAddress.title = `${address}\nClick to copy`;
  ui.walletAddress.classList.add('copyable');
  ui.walletAddress.dataset.address = address;
}

async function copyWalletAddress() {
  const address = ui.walletAddress && ui.walletAddress.dataset.address;
  if (!address) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(address);
    } else {
      const tmp = document.createElement('textarea');
      tmp.value = address;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand('copy');
      document.body.removeChild(tmp);
    }
    const original = ui.walletAddress.textContent;
    ui.walletAddress.textContent = 'Copied';
    ui.walletAddress.classList.add('copied');
    setTimeout(() => {
      ui.walletAddress.textContent = original;
      ui.walletAddress.classList.remove('copied');
    }, 1100);
  } catch (err) {
    console.warn('copy failed', err);
  }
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

function loadPlan() {
  try {
    return localStorage.getItem(PLAN_KEY) || 'free';
  } catch {
    return 'free';
  }
}

function savePlan(value) {
  plan = value;
  localStorage.setItem(PLAN_KEY, plan);
  updatePlanUI();
}

function isPro() {
  return plan === 'pro';
}

function updatePlanUI() {
  if (ui.planPill) ui.planPill.textContent = plan === 'pro' ? 'Pro' : 'Free';
  if (ui.upgradeButton) {
    ui.upgradeButton.textContent = 'Upgrade to Pro';
    ui.upgradeButton.style.display = plan === 'pro' ? 'none' : 'inline-flex';
  }
  if (ui.managePlanButton) {
    ui.managePlanButton.style.display = plan === 'pro' ? 'inline-flex' : 'none';
  }
  if (ui.narrativeBadge) ui.narrativeBadge.textContent = plan === 'pro' ? 'Pro' : 'Free';
  if (ui.deepDiveBadge) ui.deepDiveBadge.textContent = plan === 'pro' ? 'Pro' : 'Free';
}

async function fetchJSON(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    },
    credentials: 'include'
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

// Cap localStorage at 30 snapshots total — at ~30 KB each, that's ~900 KB,
// comfortably under every browser's quota. Server has the full history
// anyway; this is just a local convenience cache.
const LOCAL_HISTORY_CAP = 30;

function replaceHistoryForWallet(wallet, snapshots) {
  const history = loadHistory().filter((s) => (s.wallet || '').toLowerCase() !== (wallet || '').toLowerCase());
  const combined = [...snapshots, ...history].slice(0, LOCAL_HISTORY_CAP);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(combined));
}

async function syncProfile(wallet) {
  try {
    const profile = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/profile`);
    if (profile.wallet) {
      currentWalletProfile = profile.wallet;
      if (profile.wallet.plan) savePlan(profile.wallet.plan);
      if (profile.wallet.settings) {
        saveSettings({ frequency: profile.wallet.settings.snapshotFrequency });
        updateFrequencyRadios();
      }
      renderAccountControls(profile.wallet);
      if (ui.alertsToggle) {
        ui.alertsToggle.checked = Boolean(profile.wallet.alertsEnabled);
        ui.alertsToggle.disabled = profile.wallet.plan !== 'pro';
      }
    }
    await refreshWatchlist(wallet);
    const remote = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/snapshots`);
    if (remote.snapshots) {
      replaceHistoryForWallet(wallet, remote.snapshots);
      if (remote.snapshots.length) {
        renderSnapshot(remote.snapshots[0], remote.snapshots[1]);
      }
    }
    apiAvailable = true;
  } catch (e) {
    console.warn('API sync skipped', e.message);
    apiAvailable = false;
  }
}

function renderAccountControls(wallet) {
  if (!ui.emailStatus || !ui.emailInput || !ui.remindersToggle) return;

  if (!wallet) {
    ui.emailInput.value = '';
    ui.emailInput.disabled = true;
    ui.remindersToggle.checked = false;
    ui.remindersToggle.disabled = true;
    if (ui.saveEmailButton) ui.saveEmailButton.disabled = true;
    ui.emailStatus.textContent = currentAccount
      ? 'Backend sync unavailable. Email reminders are not configured.'
      : 'Connect a wallet to manage reminders.';
    return;
  }

  ui.emailInput.disabled = false;
  if (ui.saveEmailButton) ui.saveEmailButton.disabled = false;
  ui.emailInput.value = wallet.emailPending || wallet.email || '';
  ui.remindersToggle.checked = Boolean(wallet.settings && wallet.settings.emailEnabled && wallet.email);
  ui.remindersToggle.disabled = !wallet.email;

  if (wallet.email) {
    ui.emailStatus.textContent = wallet.emailVerifiedAt
      ? `Verified email: ${wallet.email}`
      : `Email on file: ${wallet.email}`;
  } else if (wallet.emailPending) {
    ui.emailStatus.textContent = `Confirmation sent to ${wallet.emailPending}. Open the link in that email to finish setup.`;
  } else {
    ui.emailStatus.textContent = 'Add an email to receive monthly reminders.';
  }
}

async function refreshEntitlementRemote(wallet) {
  if (!wallet) return null;
  const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/entitlements/refresh`, {
    method: 'POST',
    body: JSON.stringify({})
  });
  if (result.wallet) {
    currentWalletProfile = result.wallet;
    savePlan(result.wallet.plan || 'free');
    renderAccountControls(result.wallet);
  }
  return result.wallet || null;
}

async function requestReminderEmail(wallet) {
  const email = ui.emailInput.value.trim();
  if (!email) {
    ui.emailStatus.textContent = 'Enter an email address first.';
    return;
  }
  await fetchJSON(`${API_BASE}/auth/request`, {
    method: 'POST',
    body: JSON.stringify({ email })
  });
  currentWalletProfile = {
    ...(currentWalletProfile || {}),
    walletId: wallet,
    emailPending: email,
    email: currentWalletProfile ? currentWalletProfile.email : null,
    settings: currentWalletProfile ? currentWalletProfile.settings : { snapshotFrequency: settings.frequency, emailEnabled: false }
  };
  renderAccountControls(currentWalletProfile);
  ui.emailStatus.textContent = `Confirmation sent to ${email}.`;
}

async function authenticateWalletSession() {
  if (!currentAccount || !signer) return false;
  if (authenticatedWallet === currentAccount) return true;

  try {
    const challenge = await fetchJSON(`${API_BASE}/auth/wallet/challenge`, {
      method: 'POST',
      body: JSON.stringify({ wallet: currentAccount })
    });
    const signature = await signer.signMessage(challenge.message);
    const result = await fetchJSON(`${API_BASE}/auth/wallet/verify`, {
      method: 'POST',
      body: JSON.stringify({
        wallet: currentAccount,
        nonce: challenge.nonce,
        signature
      })
    });
    authenticatedWallet = result.wallet;
    return true;
  } catch (e) {
    console.warn('wallet auth skipped', e.message);
    authenticatedWallet = null;
    return false;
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, LOCAL_HISTORY_CAP)));
}

async function saveSnapshotRemote(wallet, snapshot) {
  if (!apiAvailable || !wallet) return;
  try {
    await fetchJSON(`${API_BASE}/api/wallet/${wallet}/snapshots`, {
      method: 'POST',
      body: JSON.stringify(snapshot)
    });
  } catch (e) {
    console.warn('saveSnapshotRemote failed', e.message);
  }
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

async function persistSettingsRemote(wallet, payload) {
  if (!apiAvailable || !wallet) return;
  try {
    const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
    if (currentWalletProfile && result.settings) {
      currentWalletProfile = {
        ...currentWalletProfile,
        settings: {
          ...(currentWalletProfile.settings || {}),
          ...result.settings
        }
      };
      renderAccountControls(currentWalletProfile);
    }
  } catch (e) {
    console.warn('persistSettingsRemote failed', e.message);
  }
}

async function ensureWallet() {
  if (provider && signer && currentAccount && currentNetwork) {
    if (!authenticatedWallet) {
      const authed = await authenticateWalletSession();
      if (authed) {
        await syncProfile(currentAccount);
      }
    }
    return true;
  }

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

    setWalletAddressDisplay(currentAccount);
    ui.networkName.textContent = `${currentNetwork.name} (${Number(currentNetwork.chainId)})`;
    setStatus('Connected', 'good');

    if (ui.revokeLink) {
      ui.revokeLink.href = `https://revoke.cash/address/${currentAccount}?chainId=${Number(currentNetwork.chainId)}`;
    }
    const authed = await authenticateWalletSession();
    if (authed) {
      await syncProfile(currentAccount);
      await persistSettingsRemote(currentAccount, { preferredChainId: Number(currentNetwork.chainId) });
    } else {
      apiAvailable = false;
      renderAccountControls(null);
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
  const nftApprovals = allowances.filter((a) => a.kind === 'nft').length;
  const erc20Unlimited = allowances.filter((a) => a.kind !== 'nft' && a.unlimited).length;
  let connectionsScore = clamp(
    100 - activeAllowances * 4 - erc20Unlimited * 8 - nftApprovals * 14,
    45,
    100
  );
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
        const confidence = clamp(0.5 + count * 0.08, 0.5, 0.95);
        const classification = confidence > 0.8 ? 'stable' : confidence > 0.65 ? 'worth_reviewing' : 'emerging_pattern';
        findings.push({
          token: token.symbol,
          label: `${token.symbol} outflow`,
          count,
          displayAmount: `${rounded} ${token.symbol}`,
          confidence,
          durationMonths: 1,
          classification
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
      { token: 'USDC', label: 'Weekly subscription', displayAmount: '6.20 USDC', count: 4, confidence: 0.82, durationMonths: 1, classification: 'stable' }
    ],
    exposures: [
      { token: 'ETH', symbol: 'ETH', amount: ethers.parseUnits('1.8', 18).toString(), decimals: 18, normalized: 1.8, native: true },
      { token: 'USDC', symbol: 'USDC', amount: ethers.parseUnits('1200', 6).toString(), decimals: 6, normalized: 1200 }
    ]
  };
}

const simulation = {
  cleared: new Set(), // keys of rows user wants to simulate revoking
  key(c) {
    return `${c.kind || 'erc20'}:${(c.tokenAddress || '').toLowerCase()}:${(c.spenderAddress || '').toLowerCase()}`;
  }
};

function renderConnections(connections) {
  if (!connections.length) {
    ui.connectionsList.classList.add('empty');
    ui.connectionsList.textContent = 'No active connections detected.';
    simulation.cleared.clear();
    updateSimulation(connections);
    return;
  }
  ui.connectionsList.classList.remove('empty');
  ui.connectionsList.innerHTML = '';

  connections.forEach((c) => {
    const key = simulation.key(c);
    const row = document.createElement('div');
    row.className = 'list-item';
    if (simulation.cleared.has(key)) row.classList.add('cleared');

    const leftWrap = document.createElement('div');
    leftWrap.className = 'connection-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'simulate-check';
    checkbox.title = 'Simulate revoking this approval';
    checkbox.checked = simulation.cleared.has(key);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) simulation.cleared.add(key);
      else simulation.cleared.delete(key);
      row.classList.toggle('cleared', checkbox.checked);
      updateSimulation(connections);
    });

    const kindLabel = c.kind === 'nft' ? 'NFT' : 'ERC-20';
    const title = document.createElement('div');
    title.innerHTML =
      `<div class="list-title">${escapeHtml(c.spender)}</div>` +
      `<div class="list-sub">${escapeHtml(c.token)} · ${kindLabel}</div>`;

    leftWrap.appendChild(checkbox);
    leftWrap.appendChild(title);

    const allowance = document.createElement('div');
    if (c.kind === 'nft') {
      allowance.innerHTML = `<div class="list-title">All items</div><div class="list-sub">setApprovalForAll</div>`;
    } else {
      const display = c.unlimited ? 'Unlimited' : formatAmount(BigInt(c.amount), c.decimals, c.token);
      allowance.innerHTML = `<div class="list-title">${escapeHtml(display)}</div><div class="list-sub">Allowance</div>`;
    }

    const actionWrap = document.createElement('div');
    actionWrap.className = 'connection-actions';
    const tone = c.kind === 'nft' ? 'danger' : c.unlimited ? 'danger' : 'warn';
    const tagLabel = c.kind === 'nft' ? 'All items' : c.unlimited ? 'Unlimited' : 'Active';
    const tag = document.createElement('span');
    tag.className = `tag ${tone}`;
    tag.textContent = tagLabel;
    actionWrap.appendChild(tag);

    const revokeBtn = document.createElement('button');
    revokeBtn.className = 'ghost small revoke-btn';
    revokeBtn.textContent = 'Revoke';
    revokeBtn.addEventListener('click', () => revokeConnection(c, revokeBtn));
    actionWrap.appendChild(revokeBtn);

    row.appendChild(leftWrap);
    row.appendChild(allowance);
    row.appendChild(actionWrap);
    ui.connectionsList.appendChild(row);
  });

  updateSimulation(connections);
}

let latestPreviousSnapshot = null;

function updateSimulation(connections) {
  if (!ui.simulationSummary || !ui.simulatedScore) return;
  if (!latestSnapshot || !connections.length || simulation.cleared.size === 0) {
    ui.simulationSummary.style.display = 'none';
    return;
  }
  const remaining = connections.filter((c) => !simulation.cleared.has(simulation.key(c)));
  // Use the previous snapshot as the server returned it, not localStorage,
  // so the simulation is consistent with what the server's score is based on.
  const categories = computeScores({
    allowances: remaining,
    exposures: latestSnapshot.exposures,
    recurring: latestSnapshot.recurring,
    previous: latestPreviousSnapshot
  });
  const overall = Math.round(
    (categories.connections + categories.activity + categories.exposure + categories.consistency) / 4
  );
  const delta = overall - latestSnapshot.overall;
  const direction = delta > 0 ? `+${delta}` : `${delta}`;
  ui.simulatedScore.textContent = `${overall} (${direction})`;
  ui.simulationSummary.style.display = 'block';
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let currentWatchlist = [];

async function refreshWatchlist(wallet) {
  if (!wallet || !apiAvailable) return;
  try {
    const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/watchlist`);
    currentWatchlist = result.watchlist || [];
    renderWatchlist();
  } catch (e) {
    console.warn('watchlist fetch failed', e.message);
  }
}

function renderWatchlist() {
  if (!ui.watchlistList) return;
  const limit = isPro() ? 10 : 1;
  if (ui.watchlistBadge) ui.watchlistBadge.textContent = `${currentWatchlist.length} / ${limit}`;
  if (!currentWatchlist.length) {
    ui.watchlistList.classList.add('empty');
    ui.watchlistList.textContent = 'No watched wallets yet.';
    return;
  }
  ui.watchlistList.classList.remove('empty');
  ui.watchlistList.innerHTML = '';
  currentWatchlist.forEach((entry) => {
    const row = document.createElement('div');
    row.className = 'list-item';
    const title = document.createElement('div');
    title.innerHTML = `<div class="list-title">${escapeHtml(entry.label || shorten(entry.address))}</div><div class="list-sub">${escapeHtml(shorten(entry.address))}</div>`;
    const actions = document.createElement('div');
    const removeBtn = document.createElement('button');
    removeBtn.className = 'ghost small';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', () => removeWatchedWallet(entry.address));
    actions.appendChild(removeBtn);
    row.appendChild(title);
    row.appendChild(actions);
    ui.watchlistList.appendChild(row);
  });
}

async function addWatchedWallet() {
  const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
  if (!wallet || !apiAvailable) {
    ui.watchlistNote.textContent = 'Connect a wallet first.';
    return;
  }
  const address = (ui.watchlistAddressInput.value || '').trim();
  const label = (ui.watchlistLabelInput.value || '').trim();
  if (!address) {
    ui.watchlistNote.textContent = 'Enter an address.';
    return;
  }
  try {
    const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/watchlist`, {
      method: 'POST',
      body: JSON.stringify({ address, label })
    });
    currentWatchlist = result.watchlist || [];
    ui.watchlistAddressInput.value = '';
    ui.watchlistLabelInput.value = '';
    ui.watchlistNote.textContent = '';
    renderWatchlist();
  } catch (e) {
    ui.watchlistNote.textContent = e.message || 'Unable to add wallet.';
  }
}

async function removeWatchedWallet(address) {
  const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
  if (!wallet) return;
  try {
    const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/watchlist/${address}`, {
      method: 'DELETE'
    });
    currentWatchlist = result.watchlist || [];
    renderWatchlist();
  } catch (e) {
    ui.watchlistNote.textContent = e.message || 'Unable to remove.';
  }
}

async function toggleAlerts(enabled) {
  const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
  if (!wallet) return;
  try {
    const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/alerts`, {
      method: 'PATCH',
      body: JSON.stringify({ alertsEnabled: enabled })
    });
    ui.alertsStatus.textContent = result.alertsEnabled
      ? 'Real-time alerts enabled. Pulse will email you on new unlimited approvals.'
      : 'Alerts disabled.';
  } catch (e) {
    ui.alertsToggle.checked = !enabled;
    ui.alertsStatus.textContent = e.message || 'Unable to toggle alerts.';
  }
}

async function deleteAccount() {
  const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
  if (!wallet) {
    if (ui.linkNote) ui.linkNote.textContent = 'Connect a wallet first.';
    return;
  }
  const confirmed = window.confirm(
    'This permanently deletes your Pulse account: wallet record, snapshot history, watchlist, and session.\n\nThis cannot be undone. Continue?'
  );
  if (!confirmed) return;
  try {
    await fetchJSON(`${API_BASE}/api/wallet/${wallet}`, { method: 'DELETE' });
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(PLAN_KEY);
    window.location.href = '/?deleted=1';
  } catch (e) {
    if (ui.linkNote) ui.linkNote.textContent = e.message || 'Delete failed.';
  }
}

async function revokeConnection(connection, button) {
  if (!currentAccount || !signer || !provider) {
    ui.linkNote.textContent = 'Connect your wallet first.';
    return;
  }
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== Number(connection.tokenAddress ? (currentNetwork.chainId) : net.chainId)) {
    // no-op: placeholder for cross-chain guard
  }
  const expectedChain = latestSnapshot && latestSnapshot.chainId;
  if (expectedChain && Number(net.chainId) !== Number(expectedChain)) {
    ui.linkNote.textContent = `Switch your wallet to ${latestSnapshot.networkName} to revoke.`;
    return;
  }
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Signing…';
  try {
    let tx;
    if (connection.kind === 'nft') {
      const nft = new ethers.Contract(
        connection.tokenAddress,
        ['function setApprovalForAll(address operator,bool approved)'],
        signer
      );
      tx = await nft.setApprovalForAll(connection.spenderAddress, false);
    } else {
      const erc20 = new ethers.Contract(
        connection.tokenAddress,
        ['function approve(address spender,uint256 amount) returns (bool)'],
        signer
      );
      tx = await erc20.approve(connection.spenderAddress, 0n);
    }
    button.textContent = 'Broadcasting…';
    await tx.wait();
    button.textContent = 'Revoked';
    ui.linkNote.textContent = `Revoked ${connection.spender} (${connection.token}).`;
  } catch (err) {
    console.warn('revoke failed', err);
    button.disabled = false;
    button.textContent = originalText;
    ui.linkNote.textContent = (err && err.shortMessage) || err.message || 'Revoke failed.';
  }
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
    const label = r.classification === 'stable' ? 'Stable pattern' : r.classification === 'worth_reviewing' ? 'Worth reviewing' : 'Emerging pattern';
    const duration = r.durationMonths ? `${r.durationMonths} mo` : '';
    tag.innerHTML = `<span class="tag ${tone}">${label}</span><div class="list-sub">Confidence ${(r.confidence * 100).toFixed(0)}% ${duration}</div>`;
    row.appendChild(title);
    row.appendChild(amt);
    row.appendChild(tag);
    ui.recurringList.appendChild(row);
  });
}

const FREE_HISTORY_MONTHS = 3;

function filterHistoryForPlan(history) {
  if (isPro()) return history;
  const cutoff = Date.now() - FREE_HISTORY_MONTHS * 31 * 24 * 60 * 60 * 1000;
  return history.filter((snap) => new Date(snap.timestamp).getTime() >= cutoff);
}

function renderHistory(history, wallet) {
  if (!history.length) {
    ui.historyList.classList.add('empty');
    ui.historyList.textContent = 'No history yet.';
    return;
  }
  const items = filterHistoryForPlan(history);
  ui.historyList.classList.remove('empty');
  ui.historyList.innerHTML = '';
  items.slice(0, 8).forEach((snap, idx) => {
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
  if (!isPro() && history.length > items.length) {
    const lock = document.createElement('div');
    lock.className = 'list-sub';
    lock.textContent = `Pulse Pro unlocks full history (${history.length - items.length} older snapshot${history.length - items.length > 1 ? 's' : ''} hidden).`;
    ui.historyList.appendChild(lock);
  }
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

function buildNarrative(snapshot, previous) {
  if (!previous) return 'Baseline established. Pulse will build perspective as more snapshots arrive.';
  const delta = snapshot.overall - previous.overall;
  const parts = [];
  if (Math.abs(delta) < 1) parts.push('Pulse remained steady this month.');
  else if (delta > 0) parts.push(`Pulse improved by ${delta.toFixed(1)} compared to last month.`);
  else parts.push(`Pulse softened by ${Math.abs(delta).toFixed(1)} compared to last month.`);
  parts.push(`Connections: ${describeConnections(snapshot.connections)}`);
  parts.push(`Activity: ${describeActivity(snapshot.recurring)}`);
  parts.push(`Exposure: ${describeExposure(snapshot.exposures)}`);
  return parts.join(' ');
}

function renderNarrative(snapshot, previous) {
  if (!ui.narrativeText) return;
  if (ui.narrativeBadge) {
    ui.narrativeBadge.textContent =
      snapshot && snapshot.narrativeSource === 'claude' ? 'Claude' : 'Pulse';
  }
  if (snapshot && snapshot.narrative) {
    ui.narrativeText.textContent = snapshot.narrative;
    return;
  }
  ui.narrativeText.textContent = buildNarrative(snapshot, previous);
}

function renderDeepDives(snapshot, previous) {
  if (!ui.deepDiveList) return;
  if (ui.deepDiveBadge) ui.deepDiveBadge.textContent = 'All plans';
  const factors = deriveFactors(snapshot, previous);
  ui.deepDiveList.classList.remove('empty');
  ui.deepDiveList.innerHTML = '';
  ['connections', 'activity', 'exposure', 'consistency'].forEach((key) => {
    const items = factors[key] || [];
    const row = document.createElement('div');
    row.className = 'list-item';
    const title = document.createElement('div');
    title.innerHTML = `<div class="list-title">${key[0].toUpperCase() + key.slice(1)}</div>`;
    const meta = document.createElement('div');
    meta.className = 'list-sub';
    meta.innerText = items.length ? items.join(' ') : 'No notable changes.';
    row.appendChild(title);
    row.appendChild(meta);
    ui.deepDiveList.appendChild(row);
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
  if (snapshot.mode === 'demo') {
    ui.snapshotNote.textContent = 'Using demo data. Connect to run a live snapshot.';
  } else if (snapshot.source === 'server' || snapshot.mode === 'cron') {
    ui.snapshotNote.textContent = 'Snapshot stored on the server.';
  } else {
    ui.snapshotNote.textContent = 'Snapshot stored locally.';
  }
  ui.trendSummary.textContent = delta === null ? 'First reading' : `Change: ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`;

  ui.scoreConnections.textContent = snapshot.categories.connections;
  ui.scoreActivity.textContent = snapshot.categories.activity;
  ui.scoreExposure.textContent = snapshot.categories.exposure;
  ui.scoreConsistency.textContent = snapshot.categories.consistency;

  ui.descConnections.textContent = describeConnections(snapshot.connections);
  ui.descActivity.textContent = describeActivity(snapshot.recurring);
  ui.descExposure.textContent = describeExposure(snapshot.exposures);
  ui.descConsistency.textContent = describeConsistency(snapshot.categories.consistency, delta);

  latestSnapshot = snapshot;
  latestPreviousSnapshot = previous || null;
  simulation.cleared.clear();
  renderConnections(snapshot.connections);
  renderRecurring(snapshot.recurring);
  renderHistory(historyForWallet(snapshot.wallet), snapshot.wallet);
  renderSuggestions(buildSuggestions(snapshot));
  renderNarrative(snapshot, previous);
  renderDeepDives(snapshot, previous);
}

function canRunManualSnapshot(trigger) {
  if (trigger !== 'manual') return true;
  if (isPro()) return true;
  const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
  const history = historyForWallet(wallet);
  const lastManual = history.find((h) => h.mode === 'manual');
  if (lastManual && !isOlderThan(lastManual.timestamp, 1)) {
    ui.snapshotNote.textContent = 'Free plan: manual snapshots limited to once per day.';
    return false;
  }
  return true;
}

function deriveChanges(snapshot, previous) {
  const changes = { connections: [], activity: [], exposure: [], consistency: [] };
  const delta = previous ? snapshot.overall - previous.overall : null;

  if (!previous) {
    changes.connections.push('Baseline established - first snapshot.');
    changes.activity.push('Baseline established - first snapshot.');
    changes.exposure.push('Baseline established - first snapshot.');
    changes.consistency.push('Baseline established - first snapshot.');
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

function deriveFactors(snapshot, previous) {
  const factors = { connections: [], activity: [], exposure: [], consistency: [] };
  if (!previous) {
    factors.connections.push('Initial connections baseline recorded.');
    factors.activity.push('Initial activity baseline recorded.');
    factors.exposure.push('Initial exposure baseline recorded.');
    factors.consistency.push('Consistency will adjust as history grows.');
    return factors;
  }

  const unlimitedNow = snapshot.connections.filter((c) => c.unlimited).length;
  const unlimitedPrev = previous.connections.filter((c) => c.unlimited).length;
  if (unlimitedNow > unlimitedPrev) factors.connections.push('Unlimited connections increased.');
  if (unlimitedNow < unlimitedPrev) factors.connections.push('Unlimited connections decreased.');
  if (!factors.connections.length) factors.connections.push('Connections profile remained similar.');

  if (snapshot.recurring.length > previous.recurring.length) {
    factors.activity.push('More recurring activity observed.');
  } else if (snapshot.recurring.length < previous.recurring.length) {
    factors.activity.push('Recurring activity reduced.');
  } else {
    factors.activity.push('Recurring activity steady.');
  }

  const assetsNow = snapshot.exposures.filter((x) => x.normalized > 0).length;
  const assetsPrev = previous.exposures.filter((x) => x.normalized > 0).length;
  if (assetsNow > assetsPrev) factors.exposure.push('Holdings became more diverse.');
  else if (assetsNow < assetsPrev) factors.exposure.push('Holdings became more concentrated.');
  else factors.exposure.push('Exposure balance stayed similar.');

  const delta = snapshot.overall - previous.overall;
  if (Math.abs(delta) < 1) factors.consistency.push('Pulse remained stable.');
  else if (delta > 0) factors.consistency.push('Pulse improved slightly.');
  else factors.consistency.push('Pulse softened slightly.');

  return factors;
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
  if (!canRunManualSnapshot(trigger)) return;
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

  if (apiAvailable) {
    try {
      const remote = await fetchJSON(`${API_BASE}/api/wallet/${currentAccount}/snapshots/run`, {
        method: 'POST',
        body: JSON.stringify({ chainId: networkId, trigger })
      });
      snap = remote.snapshot;
      previous = remote.previous || previous;
      saveSnapshot(snap);
      renderSnapshot(snap, previous);
      return;
    } catch (e) {
      console.warn('server snapshot failed', e.message);
      ui.snapshotNote.textContent = 'Backend snapshot unavailable. Falling back to local wallet analysis.';
    }
  }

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
  await saveSnapshotRemote(currentAccount, snap);
  renderSnapshot(snap, previous);
}

function initUI() {
  updatePlanUI();
  updateFrequencyRadios();
  renderAccountControls(null);

  if (ui.walletAddress) {
    ui.walletAddress.addEventListener('click', copyWalletAddress);
  }

  if (ui.watchlistAddButton) {
    ui.watchlistAddButton.addEventListener('click', addWatchedWallet);
  }

  if (ui.alertsToggle) {
    ui.alertsToggle.addEventListener('change', (e) => toggleAlerts(e.target.checked));
  }

  if (ui.deleteAccountButton) {
    ui.deleteAccountButton.addEventListener('click', deleteAccount);
  }

  renderWatchlist();

  document.querySelectorAll('input[name="frequency"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      saveSettings({ frequency: e.target.value });
      persistSettingsRemote(currentAccount || (latestSnapshot && latestSnapshot.wallet), {
        snapshotFrequency: e.target.value
      });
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

  if (ui.upgradeButton) {
    ui.upgradeButton.addEventListener('click', async () => {
      const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
      if (!wallet) {
        ui.linkNote.textContent = 'Connect a wallet first.';
        return;
      }
      if (!apiAvailable) {
        ui.linkNote.textContent = 'Backend sync unavailable.';
        return;
      }
      try {
        const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/billing/checkout`, {
          method: 'POST',
          body: JSON.stringify({ returnUrl: window.location.href })
        });
        if (result && result.url) {
          window.location.href = result.url;
          return;
        }
        ui.linkNote.textContent = 'Checkout session could not be created.';
      } catch (e) {
        if ((e.message || '').includes('503')) {
          const refreshed = await refreshEntitlementRemote(wallet);
          ui.linkNote.textContent =
            refreshed && refreshed.plan === 'pro'
              ? 'Pro access is active.'
              : 'Billing is not configured yet. Pro access is allowlisted for this build.';
          return;
        }
        ui.linkNote.textContent = e.message || 'Unable to start checkout.';
      }
    });
  }

  if (ui.managePlanButton) {
    ui.managePlanButton.addEventListener('click', async () => {
      const wallet = currentAccount || (latestSnapshot && latestSnapshot.wallet);
      if (!wallet || !apiAvailable) {
        ui.linkNote.textContent = 'Backend sync unavailable.';
        return;
      }
      try {
        const result = await fetchJSON(`${API_BASE}/api/wallet/${wallet}/billing/portal`, {
          method: 'POST',
          body: JSON.stringify({ returnUrl: window.location.href })
        });
        if (result && result.url) window.location.href = result.url;
      } catch (e) {
        ui.linkNote.textContent = e.message || 'Unable to open billing portal.';
      }
    });
  }

  if (ui.shareCardButton) {
    ui.shareCardButton.addEventListener('click', () => {
      const history = historyForWallet(currentAccount || (latestSnapshot && latestSnapshot.wallet));
      const target = latestSnapshot || history[0];
      if (!target || !target.wallet) {
        ui.linkNote.textContent = 'Run a snapshot first.';
        return;
      }
      const month = formatMonthKey(target.timestamp);
      const url = `${API_BASE || window.location.origin}/api/wallet/${target.wallet}/snapshots/${month}/card.svg`;
      window.open(url, '_blank', 'noopener');
      ui.linkNote.textContent = 'Share card opened in a new tab.';
    });
  }

  if (ui.shareFrameButton) {
    ui.shareFrameButton.addEventListener('click', async () => {
      const history = historyForWallet(currentAccount || (latestSnapshot && latestSnapshot.wallet));
      const target = latestSnapshot || history[0];
      if (!target || !target.wallet) {
        ui.linkNote.textContent = 'Run a snapshot first.';
        return;
      }
      const month = formatMonthKey(target.timestamp);
      const frameUrl = `${API_BASE || window.location.origin}/api/wallet/${target.wallet}/snapshots/${month}/frame`;
      try {
        await navigator.clipboard.writeText(frameUrl);
        ui.linkNote.textContent = 'Frame URL copied — paste it into a Farcaster cast.';
      } catch {
        ui.linkNote.textContent = frameUrl;
      }
    });
  }

  if (ui.saveEmailButton) {
    ui.saveEmailButton.addEventListener('click', async () => {
      const ok = await ensureWallet();
      if (!ok || !currentAccount) return;
      if (!apiAvailable) {
        ui.emailStatus.textContent = 'Backend sync unavailable.';
        return;
      }
      try {
        await requestReminderEmail(currentAccount);
      } catch (e) {
        ui.emailStatus.textContent = e.message || 'Unable to send confirmation email.';
      }
    });
  }

  if (ui.remindersToggle) {
    ui.remindersToggle.addEventListener('change', async (e) => {
      const ok = await ensureWallet();
      if (!ok || !currentAccount) return;
      if (!apiAvailable) {
        ui.emailStatus.textContent = 'Backend sync unavailable.';
        e.target.checked = Boolean(currentWalletProfile && currentWalletProfile.settings && currentWalletProfile.settings.emailEnabled);
        return;
      }
      try {
        await persistSettingsRemote(currentAccount, { emailEnabled: e.target.checked });
        ui.emailStatus.textContent = e.target.checked
          ? 'Monthly reminder emails enabled.'
          : 'Monthly reminder emails disabled.';
      } catch (err) {
        ui.emailStatus.textContent = err.message || 'Unable to update reminder setting.';
      }
    });
  }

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

function showFatalUI(err) {
  console.error('Pulse init failed:', err);
  let banner = document.getElementById('fatalBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'fatalBanner';
    banner.style.cssText =
      'position:fixed;top:0;left:0;right:0;background:#c2453a;color:#fff;padding:12px 16px;font-family:Manrope,sans-serif;font-size:14px;z-index:2000;text-align:center;';
    banner.innerHTML =
      'Pulse hit an error loading the dashboard. ' +
      '<a href="/" style="color:#fff;text-decoration:underline">Reload</a> ' +
      'or <a href="/?clear=1" style="color:#fff;text-decoration:underline">reset local data</a>.';
    document.body.appendChild(banner);
  }
}

// Allow ?clear=1 to wipe local cache when an error is suspected to be cache-driven.
if (window.location.search.includes('clear=1')) {
  try {
    localStorage.clear();
    history.replaceState({}, '', window.location.pathname);
  } catch (e) {
    console.warn('localStorage clear failed', e);
  }
}

window.addEventListener('error', (event) => {
  // Only treat init-time errors as fatal; later runtime errors can be handled
  // by the relevant feature path.
  if (!window.__pulseInitDone) showFatalUI(event.error || new Error(event.message));
});
window.addEventListener('unhandledrejection', (event) => {
  if (!window.__pulseInitDone) showFatalUI(event.reason || new Error('unhandled rejection'));
});

try {
  initUI();
  window.__pulseInitDone = true;
} catch (err) {
  showFatalUI(err);
}
