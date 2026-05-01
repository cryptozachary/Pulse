const { ethers } = require('ethers');

const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)');
const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)');
const APPROVAL_FOR_ALL_TOPIC = ethers.id('ApprovalForAll(address,address,bool)');

// Known NFT marketplace/operator labels (lower-cased keys).
const NFT_OPERATOR_LABELS = {
  '0x00000000006c3852cbef3e08e8df289169ede581': 'OpenSea Seaport',
  '0x1e0049783f008a0085193e00003d00cd54003c71': 'OpenSea Conduit',
  '0x000000000000ad05ccc4f10045630fb830b95127': 'Blur',
  '0x59728544b08ab483533076417fbbb2fd0b17ce3a': 'LooksRare',
  '0xf849de01b080adc3a814fabe1e2087475cf2e354': 'X2Y2',
  '0x39da41747a83aee658334415666f3ef92dd0d541': 'Blur BidPool'
};

const CHAINS = {
  1: {
    name: 'Ethereum',
    nativeSymbol: 'ETH',
    approvalBlocks: 650_000,
    transferBlocks: 650_000,
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0xA0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', decimals: 6 },
      { symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
      { symbol: 'DAI', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
      { symbol: 'WETH', address: '0xC02aaA39b223FE8D0A0E5C4F27eAD9083C756Cc2', decimals: 18 }
    ],
    spenderLabels: {
      '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
      '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap V3 Router',
      '0x00000000006c3852cbef3e08e8df289169ede581': 'OpenSea Seaport',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router',
      '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': 'Uniswap V2 Router',
      '0xdef1c0ded9bec7f1a1670819833240f027b25eff': '0x Exchange Proxy'
    },
    curatedSpenders: [
      '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      '0x00000000006c3852cbef3e08e8df289169ede581',
      '0x1111111254EEB25477B68fb85Ed929f73A960582'
    ]
  },
  10: {
    name: 'Optimism',
    nativeSymbol: 'ETH',
    approvalBlocks: 200_000,
    transferBlocks: 200_000,
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
      { symbol: 'USDT', address: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58', decimals: 6 },
      { symbol: 'DAI', address: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1', decimals: 18 },
      { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 }
    ],
    spenderLabels: {
      '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
      '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap V3 Router',
      '0x794a61358d6845594f94dc1db02a252b5b4814ad': 'Aave V3',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router'
    },
    curatedSpenders: [
      '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
      '0x794a61358D6845594F94dc1DB02A252b5b4814aD'
    ]
  },
  137: {
    name: 'Polygon',
    nativeSymbol: 'MATIC',
    approvalBlocks: 500_000,
    transferBlocks: 500_000,
    tokens: [
      { symbol: 'MATIC', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', decimals: 6 },
      { symbol: 'USDT', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
      { symbol: 'DAI', address: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063', decimals: 18 },
      { symbol: 'WETH', address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', decimals: 18 }
    ],
    spenderLabels: {
      '0xa5e0829caced8ffdd4de3c43696c57f7d7a678ff': 'QuickSwap',
      '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
      '0x794a61358d6845594f94dc1db02a252b5b4814ad': 'Aave V3',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router'
    },
    curatedSpenders: [
      '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
      '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      '0x794a61358D6845594F94dc1DB02A252b5b4814aD'
    ]
  },
  8453: {
    name: 'Base',
    nativeSymbol: 'ETH',
    approvalBlocks: 250_000,
    transferBlocks: 250_000,
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
      { symbol: 'DAI', address: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', decimals: 18 },
      { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
      { symbol: 'cbETH', address: '0x2Ae3F1Ec7F1F5012CFEab0185bfc7aa3cf0DEc22', decimals: 18 }
    ],
    spenderLabels: {
      '0x2626664c2603336e57b271c5c0b26f421741e481': 'Uniswap V3 Router',
      '0xba77ef812faad1361794dc9c09e1afc70d17bcb1': 'Aerodrome Router',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router',
      '0x4cbf1a9c733d62e5dbed40b1baea15660a36b5d1': 'BaseSwap Router'
    },
    curatedSpenders: [
      '0x2626664c2603336E57B271c5C0b26F421741e481',
      '0xBA77Ef812FAAD1361794dc9c09e1afc70d17BcB1'
    ]
  },
  324: {
    name: 'zkSync Era',
    nativeSymbol: 'ETH',
    approvalBlocks: 300_000,
    transferBlocks: 300_000,
    // zkSync Era has a rapidly evolving token ecosystem; the curated list
    // stays intentionally small and dynamic Approval discovery carries the load.
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'WETH', address: '0x5AEa5775959fBC2557Cc8789bC1bf90A239D9a91', decimals: 18 }
    ],
    spenderLabels: {
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router'
    },
    curatedSpenders: []
  },
  42161: {
    name: 'Arbitrum',
    nativeSymbol: 'ETH',
    approvalBlocks: 2_000_000,
    transferBlocks: 2_000_000,
    tokens: [
      { symbol: 'ETH', address: ethers.ZeroAddress, decimals: 18, native: true },
      { symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
      { symbol: 'USDT', address: '0xfd086bc7CD5C481DCC9C85ebE478A1C0b69FCbb9', decimals: 6 },
      { symbol: 'DAI', address: '0xda10009cbd5d07dd0cecc66161fc93d7c9000da1', decimals: 18 },
      { symbol: 'WETH', address: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', decimals: 18 }
    ],
    spenderLabels: {
      '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap V3 Router',
      '0x489ee077994b6658eafa855c308275ead8097c4a': 'GMX Router',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router'
    },
    curatedSpenders: [
      '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45',
      '0x489ee077994b6658eafa855c308275ead8097c4a',
      '0x1111111254EEB25477B68fb85Ed929f73A960582'
    ]
  }
};

// Preserve the original export shape for callers that expect WATCHLIST.
const WATCHLIST = Object.fromEntries(
  Object.entries(CHAINS).map(([id, spec]) => [
    id,
    {
      name: spec.name,
      nativeSymbol: spec.nativeSymbol,
      tokens: spec.tokens,
      spenders: (spec.curatedSpenders || []).map((addr) => ({
        label: spec.spenderLabels[addr.toLowerCase()] || shortAddress(addr),
        address: addr
      }))
    }
  ])
);

const ERC20_ABI = [
  'function allowance(address owner,address spender) view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

const NFT_ABI = [
  'function isApprovedForAll(address owner,address operator) view returns (bool)',
  'function name() view returns (string)',
  'function symbol() view returns (string)'
];

// Scoring knobs. Extracted so they're tunable in one place once we have
// outcome data to calibrate against (e.g. which wallets actually suffered
// approval exploits, which concentrations actually hurt in a drawdown).
const SCORING = {
  connections: {
    base: 100,                // wallet with no approvals starts here
    perAllowance: 4,          // each active approval shaves 4
    perUnlimited: 8,          // unlimited ERC-20 approvals penalised on top
    perNftApprovedForAll: 14, // setApprovalForAll hands over the whole collection
    emptyWallet: 96,          // reward the "clean slate" case
    floor: 45
  },
  activity: {
    base: 98,
    perSubscription: 10,      // stable, high-confidence recurring outflow
    perReview: 5,             // irregular pattern worth a human look
    floor: 45
  },
  exposure: {
    base: 65,
    perAsset: 6,              // diversity bonus per distinct asset
    maxDiversityBonus: 18,    // cap on stacking the per-asset bonus
    singleAssetPenalty: 12,   // only one asset held
    concentrationThreshold: 0.8, // top asset > 80% of total
    concentrationPenalty: 10,
    emptyWallet: 70,
    floor: 40
  },
  consistency: {
    noHistory: 90,            // baseline consistency score on first snapshot
    base: 96,                 // subtract driftMultiplier × |overall delta|
    driftMultiplier: 1.2,
    floor: 50
  }
};

function shortAddress(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatAmount(raw, decimals, symbol) {
  const value = Number(ethers.formatUnits(raw, decimals));
  if (!value) return `0 ${symbol}`;
  if (value < 0.01) return `<0.01 ${symbol}`;
  return `${value.toFixed(value < 10 ? 2 : 1)} ${symbol}`;
}

function median(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function classifyCadence(days) {
  if (days >= 5 && days <= 9) return 'weekly';
  if (days >= 12 && days <= 17) return 'biweekly';
  if (days >= 25 && days <= 35) return 'monthly';
  if (days >= 84 && days <= 96) return 'quarterly';
  return null;
}

function createTokenMetaCache(provider, spec) {
  const cache = new Map();
  return async function tokenMeta(address) {
    const key = address.toLowerCase();
    if (cache.has(key)) return cache.get(key);
    const curated = spec.tokens.find((t) => t.address.toLowerCase() === key);
    if (curated && !curated.native) {
      cache.set(key, { symbol: curated.symbol, decimals: curated.decimals, address });
      return cache.get(key);
    }
    const contract = new ethers.Contract(address, ERC20_ABI, provider);
    try {
      const [symbol, decimals] = await Promise.all([contract.symbol(), contract.decimals()]);
      const meta = { symbol: String(symbol), decimals: Number(decimals), address };
      cache.set(key, meta);
      return meta;
    } catch {
      const fallback = { symbol: shortAddress(address), decimals: 18, address };
      cache.set(key, fallback);
      return fallback;
    }
  };
}

async function curatedApprovalScan(provider, spec, owner) {
  const pairs = [];
  for (const token of spec.tokens) {
    if (token.native) continue;
    for (const spenderAddress of spec.curatedSpenders || []) {
      pairs.push({ token, spenderAddress });
    }
  }

  const rows = await Promise.all(
    pairs.map(async ({ token, spenderAddress }) => {
      try {
        const contract = new ethers.Contract(token.address, ERC20_ABI, provider);
        const allowance = await contract.allowance(owner, spenderAddress);
        if (allowance === 0n) return null;
        const unlimited = allowance > ethers.parseUnits('100000000', token.decimals);
        return {
          kind: 'erc20',
          token: token.symbol,
          tokenAddress: token.address,
          spender: spec.spenderLabels[spenderAddress.toLowerCase()] || shortAddress(spenderAddress),
          spenderAddress,
          amount: allowance.toString(),
          decimals: token.decimals,
          unlimited
        };
      } catch {
        return null;
      }
    })
  );

  return rows.filter(Boolean);
}

async function discoverApprovals(provider, spec, owner) {
  const latestBlock = Number(await provider.getBlockNumber());
  const fromBlock = Math.max(latestBlock - (spec.approvalBlocks || 250_000), 0);

  let logs;
  try {
    logs = await provider.getLogs({
      fromBlock,
      toBlock: latestBlock,
      topics: [APPROVAL_TOPIC, ethers.zeroPadValue(owner, 32)]
    });
  } catch {
    // RPC rejected the range; fall back to the curated scan.
    return curatedApprovalScan(provider, spec, owner);
  }

  const pairs = new Map();
  for (const log of logs) {
    const spenderAddress = ethers.getAddress('0x' + log.topics[2].slice(26));
    const tokenAddress = ethers.getAddress(log.address);
    const key = `${tokenAddress.toLowerCase()}:${spenderAddress.toLowerCase()}`;
    if (!pairs.has(key)) pairs.set(key, { tokenAddress, spenderAddress });
  }

  const tokenMeta = createTokenMetaCache(provider, spec);
  const results = [];

  await Promise.all(
    [...pairs.values()].map(async ({ tokenAddress, spenderAddress }) => {
      try {
        const contract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
        const allowance = await contract.allowance(owner, spenderAddress);
        if (allowance === 0n) return;
        const meta = await tokenMeta(tokenAddress);
        const unlimited = allowance > ethers.parseUnits('100000000', meta.decimals);
        const spenderLabel =
          spec.spenderLabels[spenderAddress.toLowerCase()] || shortAddress(spenderAddress);
        results.push({
          kind: 'erc20',
          token: meta.symbol,
          tokenAddress,
          spender: spenderLabel,
          spenderAddress,
          amount: allowance.toString(),
          decimals: meta.decimals,
          unlimited
        });
      } catch {
        // Skip pair on read failure.
      }
    })
  );

  results.sort((a, b) => {
    if (a.unlimited !== b.unlimited) return a.unlimited ? -1 : 1;
    return a.token.localeCompare(b.token);
  });

  return results;
}

async function discoverNftApprovals(provider, spec, owner) {
  const latestBlock = Number(await provider.getBlockNumber());
  const fromBlock = Math.max(latestBlock - (spec.approvalBlocks || 250_000), 0);

  let logs;
  try {
    logs = await provider.getLogs({
      fromBlock,
      toBlock: latestBlock,
      topics: [APPROVAL_FOR_ALL_TOPIC, ethers.zeroPadValue(owner, 32)]
    });
  } catch {
    return [];
  }

  // Dedupe by (contract, operator), keep the most recent log for truth.
  const pairs = new Map();
  for (const log of logs) {
    const operatorAddress = ethers.getAddress('0x' + log.topics[2].slice(26));
    const contractAddress = ethers.getAddress(log.address);
    const key = `${contractAddress.toLowerCase()}:${operatorAddress.toLowerCase()}`;
    pairs.set(key, { contractAddress, operatorAddress, blockNumber: log.blockNumber });
  }

  const nameCache = new Map();
  async function collectionName(address) {
    const key = address.toLowerCase();
    if (nameCache.has(key)) return nameCache.get(key);
    const contract = new ethers.Contract(address, NFT_ABI, provider);
    try {
      const name = await contract.name();
      nameCache.set(key, String(name));
      return nameCache.get(key);
    } catch {
      try {
        const symbol = await contract.symbol();
        nameCache.set(key, String(symbol));
        return nameCache.get(key);
      } catch {
        nameCache.set(key, shortAddress(address));
        return nameCache.get(key);
      }
    }
  }

  const results = await Promise.all(
    [...pairs.values()].map(async ({ contractAddress, operatorAddress }) => {
      try {
        const contract = new ethers.Contract(contractAddress, NFT_ABI, provider);
        const approved = await contract.isApprovedForAll(owner, operatorAddress);
        if (!approved) return null;
        const name = await collectionName(contractAddress);
        const operatorLabel =
          NFT_OPERATOR_LABELS[operatorAddress.toLowerCase()] ||
          (spec.spenderLabels && spec.spenderLabels[operatorAddress.toLowerCase()]) ||
          shortAddress(operatorAddress);
        return {
          kind: 'nft',
          token: name,
          tokenAddress: contractAddress,
          spender: operatorLabel,
          spenderAddress: operatorAddress,
          amount: null,
          decimals: null,
          unlimited: true,
          approvedForAll: true
        };
      } catch {
        return null;
      }
    })
  );

  return results.filter(Boolean);
}

async function collectBalances(provider, spec, owner) {
  const nativePromise = provider
    .getBalance(owner)
    .then((nativeBal) => ({
      token: spec.nativeSymbol || 'ETH',
      symbol: spec.nativeSymbol || 'ETH',
      amount: nativeBal.toString(),
      decimals: 18,
      normalized: Number(ethers.formatUnits(nativeBal, 18)),
      native: true
    }))
    .catch(() => null);

  const tokenPromises = spec.tokens
    .filter((token) => !token.native)
    .map(async (token) => {
      try {
        const contract = new ethers.Contract(token.address, ERC20_ABI, provider);
        const bal = await contract.balanceOf(owner);
        return {
          token: token.symbol,
          symbol: token.symbol,
          amount: bal.toString(),
          decimals: token.decimals,
          normalized: Number(ethers.formatUnits(bal, token.decimals)),
          native: false
        };
      } catch {
        return null;
      }
    });

  const results = await Promise.all([nativePromise, ...tokenPromises]);
  return results.filter(Boolean);
}

async function detectRecurring(provider, spec, owner) {
  const latestBlock = Number(await provider.getBlockNumber());
  const fromBlock = Math.max(latestBlock - (spec.transferBlocks || 250_000), 0);

  let outLogs = [];
  try {
    outLogs = await provider.getLogs({
      fromBlock,
      toBlock: latestBlock,
      topics: [TRANSFER_TOPIC, ethers.zeroPadValue(owner, 32)]
    });
  } catch {
    return [];
  }

  if (!outLogs.length) return [];

  // Group by (tokenAddress, counterparty receiving the outflow)
  const groups = new Map();
  for (const log of outLogs) {
    const tokenKey = log.address.toLowerCase();
    const counterpartyRaw = '0x' + log.topics[2].slice(26);
    const counterparty = ethers.getAddress(counterpartyRaw);
    if (counterparty.toLowerCase() === owner.toLowerCase()) continue; // self-transfers
    const key = `${tokenKey}:${counterparty.toLowerCase()}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        tokenAddress: ethers.getAddress(log.address),
        counterparty,
        logs: []
      };
      groups.set(key, group);
    }
    group.logs.push({ blockNumber: log.blockNumber, amount: BigInt(log.data) });
  }

  const candidates = [...groups.values()].filter((g) => g.logs.length >= 3);
  if (!candidates.length) return [];

  // Fetch block timestamps once per unique block
  const blockNumbers = new Set();
  for (const g of candidates) for (const l of g.logs) blockNumbers.add(l.blockNumber);
  const blockTimes = new Map();
  await Promise.all(
    [...blockNumbers].map(async (n) => {
      try {
        const block = await provider.getBlock(n);
        if (block) blockTimes.set(n, Number(block.timestamp));
      } catch {
        // Skip on failure.
      }
    })
  );

  const tokenMeta = createTokenMetaCache(provider, spec);
  const findings = [];

  for (const group of candidates) {
    const times = group.logs
      .map((l) => blockTimes.get(l.blockNumber))
      .filter((t) => typeof t === 'number')
      .sort((a, b) => a - b);
    if (times.length < 3) continue;

    const intervals = [];
    for (let i = 1; i < times.length; i++) intervals.push(times[i] - times[i - 1]);
    const medianInterval = median(intervals);
    const meanInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance =
      intervals.reduce((a, b) => a + (b - meanInterval) ** 2, 0) / intervals.length;
    const stdDev = Math.sqrt(variance);
    const cv = meanInterval > 0 ? stdDev / meanInterval : 1;
    const days = medianInterval / 86400;
    const cadence = classifyCadence(days);

    const meta = await tokenMeta(group.tokenAddress);
    const normalizedAmounts = group.logs.map((l) => Number(ethers.formatUnits(l.amount, meta.decimals)));
    const avgAmount = normalizedAmounts.reduce((a, b) => a + b, 0) / normalizedAmounts.length;
    const counterpartyLabel =
      spec.spenderLabels[group.counterparty.toLowerCase()] || shortAddress(group.counterparty);

    let classification;
    if (cadence && cv < 0.3) classification = 'subscription';
    else if (cv < 0.5) classification = 'worth_reviewing';
    else classification = 'emerging_pattern';

    const confidence = clamp(
      0.55 + group.logs.length * 0.05 - cv * 0.3 + (cadence ? 0.1 : 0),
      0.4,
      0.95
    );

    const spanSeconds = times[times.length - 1] - times[0];
    const durationMonths = Math.max(1, Math.round(spanSeconds / (30 * 86400)));
    const displayAmount = `${avgAmount < 10 ? avgAmount.toFixed(4) : avgAmount.toFixed(2)} ${meta.symbol}`;

    findings.push({
      token: meta.symbol,
      tokenAddress: meta.address,
      counterparty: group.counterparty,
      counterpartyLabel,
      label: `${meta.symbol} → ${counterpartyLabel}`,
      count: group.logs.length,
      displayAmount,
      avgAmount,
      cadence: cadence || 'irregular',
      cadenceDays: Number(days.toFixed(1)),
      coefficientOfVariation: Number(cv.toFixed(2)),
      durationMonths,
      confidence: Number(confidence.toFixed(2)),
      classification
    });
  }

  findings.sort((a, b) => b.confidence - a.confidence);
  return findings.slice(0, 12);
}

function computeScores({ allowances, exposures, recurring, previous }) {
  const C = SCORING.connections;
  const activeAllowances = allowances.length;
  const nftApprovals = allowances.filter((a) => a.kind === 'nft');
  const erc20Unlimited = allowances.filter((a) => a.kind !== 'nft' && a.unlimited).length;
  let connectionsScore = clamp(
    C.base -
      activeAllowances * C.perAllowance -
      erc20Unlimited * C.perUnlimited -
      nftApprovals.length * C.perNftApprovedForAll,
    C.floor,
    100
  );
  if (!activeAllowances) connectionsScore = C.emptyWallet;

  const A = SCORING.activity;
  const subscriptionCount = recurring.filter((r) => r.classification === 'subscription').length;
  const reviewCount = recurring.filter((r) => r.classification === 'worth_reviewing').length;
  const activityScore = clamp(
    A.base - subscriptionCount * A.perSubscription - reviewCount * A.perReview,
    A.floor,
    100
  );

  const E = SCORING.exposure;
  const activeAssets = exposures.filter((x) => x.normalized > 0);
  const diversity = activeAssets.length;
  let exposureScore = E.base + Math.min(diversity * E.perAsset, E.maxDiversityBonus);
  if (diversity === 0) exposureScore = E.emptyWallet;
  if (diversity === 1) exposureScore -= E.singleAssetPenalty;
  const total = activeAssets.reduce((acc, x) => acc + x.normalized, 0);
  const top = total ? Math.max(...activeAssets.map((x) => x.normalized)) : 0;
  const topShare = total ? top / total : 0;
  if (topShare > E.concentrationThreshold) exposureScore -= E.concentrationPenalty;
  exposureScore = clamp(exposureScore, E.floor, 100);

  const K = SCORING.consistency;
  let consistencyScore = K.noHistory;
  if (previous) {
    const drift = Math.abs(
      (previous.overall || 0) - (connectionsScore + activityScore + exposureScore) / 3
    );
    consistencyScore = clamp(K.base - drift * K.driftMultiplier, K.floor, 100);
  }

  return {
    connections: Math.round(connectionsScore),
    activity: Math.round(activityScore),
    exposure: Math.round(exposureScore),
    consistency: Math.round(consistencyScore)
  };
}

function createPulseEngine({ rpcUrls = {} } = {}) {
  function getSpec(chainId) {
    return CHAINS[Number(chainId)] || null;
  }

  function getProvider(chainId) {
    const rpcUrl = rpcUrls[Number(chainId)];
    if (!rpcUrl) {
      throw new Error(`RPC not configured for chain ${chainId}`);
    }
    return new ethers.JsonRpcProvider(rpcUrl);
  }

  async function createSnapshot({ walletId, chainId, previous = null, trigger = 'manual' }) {
    const spec = getSpec(chainId);
    if (!spec) {
      throw new Error(`Unsupported chain ${chainId}`);
    }

    const provider = getProvider(chainId);
    const [erc20Allowances, nftAllowances, exposures, recurring] = await Promise.all([
      discoverApprovals(provider, spec, walletId),
      discoverNftApprovals(provider, spec, walletId),
      collectBalances(provider, spec, walletId),
      detectRecurring(provider, spec, walletId)
    ]);
    const allowances = [...erc20Allowances, ...nftAllowances];

    const categories = computeScores({ allowances, exposures, recurring, previous });
    const overall = Math.round(
      (categories.connections + categories.activity + categories.exposure + categories.consistency) / 4
    );

    return {
      wallet: walletId,
      networkName: spec.name,
      chainId: Number(chainId),
      timestamp: new Date().toISOString(),
      overall,
      categories,
      mode: trigger,
      source: 'server',
      connections: allowances,
      recurring,
      exposures
    };
  }

  return {
    createSnapshot,
    getSpec
  };
}

module.exports = {
  CHAINS,
  WATCHLIST,
  createPulseEngine,
  formatAmount,
  classifyCadence,
  // Internal helpers exposed for tests. Don't depend on these from other
  // server modules — call createSnapshot() instead.
  __testables: {
    discoverApprovals,
    discoverNftApprovals,
    detectRecurring,
    collectBalances,
    computeScores,
    curatedApprovalScan
  }
};
