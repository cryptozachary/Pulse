const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Wallet } = require('ethers');

const { createApp } = require('../server/app');
const { buildWalletMessage, verifyWalletSignature } = require('../server/auth');
const { createMonthlyRunner } = require('../server/cron');
const { buildSettingsSetOps } = require('../server/storage');

const WALLET_A = '0x1111111111111111111111111111111111111111';
const WALLET_B = '0x2222222222222222222222222222222222222222';

async function withServer(app, run) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function createMemoryDeps() {
  const state = {
    wallets: {},
    snapshots: [],
    emails: [],
    processedEvents: new Set()
  };

  function ensureWallet(walletId) {
    if (!state.wallets[walletId]) {
      state.wallets[walletId] = {
        walletId,
        email: null,
        emailPending: null,
        emailVerifiedAt: null,
        plan: 'free',
        watchlist: [],
        alertsEnabled: false,
        settings: {
          snapshotFrequency: 'monthly',
          emailEnabled: false,
          preferredChainId: null
        }
      };
    }
    return state.wallets[walletId];
  }

  const storage = {
    getWallet: async (walletId) => ensureWallet(walletId),
    updatePlan: async (walletId, plan) => {
      const wallet = ensureWallet(walletId);
      wallet.plan = plan;
      return plan;
    },
    updateSettings: async (walletId, updates) => {
      const wallet = ensureWallet(walletId);
      wallet.settings = { ...wallet.settings, ...Object.fromEntries(Object.entries(updates).filter(([, value]) => value !== undefined)) };
      return wallet.settings;
    },
    setPendingEmail: async (walletId, email) => {
      ensureWallet(walletId).emailPending = email;
      return email;
    },
    confirmEmail: async (walletId, email) => {
      const wallet = ensureWallet(walletId);
      wallet.email = email;
      wallet.emailPending = null;
      wallet.emailVerifiedAt = new Date();
      return email;
    },
    listSnapshots: async (walletId, limit = 50) =>
      state.snapshots.filter((snapshot) => snapshot.walletId === walletId).slice(0, limit),
    storeSnapshot: async (walletId, snapshot) => {
      const stored = { ...snapshot, walletId };
      state.snapshots.unshift(stored);
      return stored;
    },
    markReminderSent: async (walletId, month) => {
      ensureWallet(walletId).lastReminderMonth = month;
      return month;
    },
    countSnapshotsSince: async (walletId, since) =>
      state.snapshots.filter(
        (s) => s.walletId === walletId && new Date(s.timestamp) >= since
      ).length,
    wasEventProcessed: async (eventId) => state.processedEvents.has(eventId),
    markEventProcessed: async (eventId) => {
      state.processedEvents.add(eventId);
    },
    deleteWalletData: async (walletId) => {
      delete state.wallets[walletId];
      state.snapshots = state.snapshots.filter((s) => s.walletId !== walletId);
    },
    listWatchedWallets: async (walletId) => ensureWallet(walletId).watchlist || [],
    addWatchedWallet: async (walletId, entry) => {
      const wallet = ensureWallet(walletId);
      wallet.watchlist = [...(wallet.watchlist || []), { ...entry, addedAt: new Date() }];
      return wallet.watchlist;
    },
    removeWatchedWallet: async (walletId, target) => {
      const wallet = ensureWallet(walletId);
      wallet.watchlist = (wallet.watchlist || []).filter(
        (w) => w.address.toLowerCase() !== target.toLowerCase()
      );
      return wallet.watchlist;
    },
    updateAlertState: async (walletId, updates) => {
      const wallet = ensureWallet(walletId);
      Object.assign(wallet, updates);
      return updates;
    },
    updateSubscription: async (walletId, updates) => {
      const wallet = ensureWallet(walletId);
      if (updates.status !== undefined) wallet.subscriptionStatus = updates.status;
      if (updates.subscriptionId !== undefined) wallet.stripeSubscriptionId = updates.subscriptionId;
      if (updates.customerId !== undefined) wallet.stripeCustomerId = updates.customerId;
      return wallet;
    },
    findWalletByCustomerId: async (customerId) => {
      const found = Object.values(state.wallets).find((w) => w.stripeCustomerId === customerId);
      return found ? found.walletId : null;
    },
    tryRecordAlertOnce: async (key) => {
      if (!state.sentAlerts) state.sentAlerts = new Set();
      if (state.sentAlerts.has(key)) return false;
      state.sentAlerts.add(key);
      return true;
    }
  };

  return {
    state,
    config: {
      baseUrl: 'http://localhost:4000',
      appOrigin: null,
      entitlements: { proWallets: [WALLET_A] },
      rpcUrls: {},
      rateLimit: { windowMs: 60_000, max: 500, authMax: 500, snapshotMax: 500, cardMax: 500 },
      session: { cookieName: 'pulse_session', secureCookies: false, ttlMs: 60_000 },
      budgets: { freeSnapshotsPerDay: 5, proSnapshotsPerDay: 60 }
    },
    auth: {
      getSession: async (sessionId) => (sessionId === 'valid-session' ? { walletId: WALLET_A } : null),
      issueMagicLink: async () => 'http://localhost:4000/auth/verify?token=test',
      issueWalletChallenge: async (wallet) => ({ wallet, nonce: 'nonce', message: 'sign me' }),
      verifyWalletChallenge: async () => ({
        sessionId: 'new-session',
        walletId: WALLET_A,
        expiresAt: new Date(Date.now() + 60_000)
      }),
      consumeToken: async () => null,
      destroySession: async () => {},
      destroyAllSessionsForWallet: async () => 1
    },
    storage,
    email: {
      sendEmail: async (...args) => {
        state.emails.push(args);
      }
    },
    pulseEngine: {
      createSnapshot: async ({ walletId, chainId, previous, trigger }) => ({
        wallet: walletId,
        networkName: 'Ethereum',
        chainId,
        timestamp: new Date().toISOString(),
        overall: previous ? previous.overall + 1 : 88,
        categories: { connections: 90, activity: 86, exposure: 88, consistency: 89 },
        mode: trigger,
        source: 'server',
        connections: [],
        recurring: [],
        exposures: []
      })
    },
    logger: {
      info() {},
      warn() {},
      error() {},
      debug() {},
      log() {}
    }
  };
}

test('wallet challenge verification accepts the signer and rejects another wallet', async () => {
  const wallet = Wallet.createRandom();
  const otherWallet = Wallet.createRandom();
  const nonce = 'test-nonce';
  const signature = await wallet.signMessage(buildWalletMessage(wallet.address, nonce));

  assert.equal(verifyWalletSignature(wallet.address, nonce, signature), true);
  assert.equal(verifyWalletSignature(otherWallet.address, nonce, signature), false);
});

test('settings updates map into nested wallet settings keys', () => {
  const setOps = buildSettingsSetOps({
    snapshotFrequency: 'manual',
    emailEnabled: true,
    preferredChainId: 137
  });

  assert.equal(setOps['settings.snapshotFrequency'], 'manual');
  assert.equal(setOps['settings.emailEnabled'], true);
  assert.equal(setOps['settings.preferredChainId'], 137);
  assert.ok(setOps.updatedAt instanceof Date);
});

test('wallet routes reject access to a different wallet id', async () => {
  const deps = createMemoryDeps();
  const app = createApp(deps);

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/wallet/${WALLET_B}/profile`, {
      headers: {
        Cookie: 'pulse_session=valid-session'
      }
    });

    assert.equal(response.status, 403);
  });
});

test('snapshot run stores a snapshot and returns it through the list endpoint', async () => {
  const deps = createMemoryDeps();
  const app = createApp(deps);

  await withServer(app, async (baseUrl) => {
    const runResponse = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/snapshots/run`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseUrl,
        Cookie: 'pulse_session=valid-session'
      },
      body: JSON.stringify({ chainId: 1, trigger: 'manual' })
    });

    assert.equal(runResponse.status, 200);
    const runPayload = await runResponse.json();
    assert.equal(runPayload.snapshot.walletId, WALLET_A);
    assert.equal(runPayload.snapshot.source, 'server');

    const listResponse = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/snapshots`, {
      headers: {
        Cookie: 'pulse_session=valid-session'
      }
    });
    assert.equal(listResponse.status, 200);
    const listPayload = await listResponse.json();
    assert.equal(listPayload.snapshots.length, 1);
    assert.equal(listPayload.snapshots[0].walletId, WALLET_A);
  });
});

test('monthly runner creates a snapshot and sends an email for stale wallets', async () => {
  const deps = createMemoryDeps();
  deps.state.wallets[WALLET_A] = {
    walletId: WALLET_A,
    email: 'owner@example.com',
    emailPending: null,
    emailVerifiedAt: new Date(),
    plan: 'free',
    settings: {
      snapshotFrequency: 'monthly',
      emailEnabled: true,
      preferredChainId: 1
    }
  };

  const runMonthly = createMonthlyRunner(deps);
  const db = {
    collection(name) {
      assert.equal(name, 'wallets');
      return {
        find() {
          return {
            toArray: async () => [deps.state.wallets[WALLET_A]]
          };
        }
      };
    }
  };

  await runMonthly(db);

  assert.equal(deps.state.snapshots.length, 1);
  assert.equal(deps.state.emails.length, 1);
  assert.match(deps.state.emails[0][1], /monthly Pulse check-in/i);
});

test('snapshot cap returns 429 for Free wallets after the daily limit', async () => {
  const deps = createMemoryDeps();
  // Mark this wallet as Free explicitly (entitlements would otherwise allowlist it).
  deps.config.entitlements.proWallets = [];
  deps.config.budgets.freeSnapshotsPerDay = 2;
  const app = createApp(deps);

  await withServer(app, async (baseUrl) => {
    const headers = {
      'Content-Type': 'application/json',
      Origin: baseUrl,
      Cookie: 'pulse_session=valid-session'
    };

    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/snapshots/run`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ chainId: 1, trigger: 'manual' })
      });
      assert.equal(res.status, 200, `snapshot ${i + 1} should succeed`);
    }

    const blocked = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/snapshots/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ chainId: 1, trigger: 'manual' })
    });
    assert.equal(blocked.status, 429);
    const body = await blocked.json();
    assert.match(body.error, /per day|daily/i);
  });
});

test('webhook idempotency: a duplicated event is processed only once', async () => {
  const deps = createMemoryDeps();
  const stripeEvents = [];
  const billing = require('../server/billing').createBillingService({
    config: deps.config,
    storage: deps.storage,
    stripe: { /* unused; we won't call live methods */ },
    logger: { warn() {}, error() {} }
  });

  const event = {
    id: 'evt_dup_test_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        client_reference_id: WALLET_A,
        customer: 'cus_test_1',
        subscription: 'sub_test_1'
      }
    }
  };

  await billing.handleEvent(event);
  await billing.handleEvent(event);
  await billing.handleEvent(event);

  // Subscription should be updated to 'active' regardless, but the second/third
  // calls should short-circuit on the processed-events check.
  assert.equal(deps.state.wallets[WALLET_A].subscriptionStatus, 'active');
  assert.equal(deps.state.processedEvents.size, 1);
  assert.ok(deps.state.processedEvents.has('evt_dup_test_1'));
  void stripeEvents; // unused; kept to assert intent
});

test('narrative service falls back to heuristic without an API key', async () => {
  const { createNarrativeService } = require('../server/narrative');
  const service = createNarrativeService({ config: { anthropic: {} } });
  const result = await service.generate({
    snapshot: {
      overall: 80,
      categories: { connections: 80, activity: 80, exposure: 80, consistency: 80 },
      connections: [{ token: 'USDC', spender: 'Uniswap', unlimited: true }],
      recurring: [],
      exposures: [{ symbol: 'ETH', normalized: 1.5 }]
    },
    previous: null
  });
  assert.equal(result.source, 'heuristic');
  assert.ok(result.text && result.text.length > 0);
});

test('watchlist add/list/delete + free plan limit enforced', async () => {
  const deps = createMemoryDeps();
  // Force WALLET_A onto the Free plan for the limit test.
  deps.config.entitlements.proWallets = [];
  const app = createApp(deps);
  const target1 = '0x3333333333333333333333333333333333333333';
  const target2 = '0x4444444444444444444444444444444444444444';

  await withServer(app, async (baseUrl) => {
    const headers = {
      'Content-Type': 'application/json',
      Origin: baseUrl,
      Cookie: 'pulse_session=valid-session'
    };

    const empty = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/watchlist`, { headers });
    assert.equal((await empty.json()).watchlist.length, 0);

    const added = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/watchlist`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ address: target1, label: 'cold storage' })
    });
    assert.equal(added.status, 200);
    assert.equal((await added.json()).watchlist.length, 1);

    // Free plan only allows 1 watched wallet.
    const blocked = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/watchlist`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ address: target2 })
    });
    assert.equal(blocked.status, 402);

    const removed = await fetch(`${baseUrl}/api/wallet/${WALLET_A}/watchlist/${target1}`, {
      method: 'DELETE',
      headers
    });
    assert.equal((await removed.json()).watchlist.length, 0);
  });
});

test('delete-my-data tears down wallet record, snapshots, and session', async () => {
  const deps = createMemoryDeps();
  deps.state.wallets[WALLET_A] = {
    walletId: WALLET_A,
    plan: 'free',
    settings: { snapshotFrequency: 'monthly', emailEnabled: false, preferredChainId: 1 }
  };
  deps.state.snapshots.push({ walletId: WALLET_A, timestamp: new Date().toISOString(), overall: 80 });
  const app = createApp(deps);

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/wallet/${WALLET_A}`, {
      method: 'DELETE',
      headers: {
        Origin: baseUrl,
        Cookie: 'pulse_session=valid-session'
      }
    });
    assert.equal(res.status, 200);
    assert.equal(deps.state.wallets[WALLET_A], undefined);
    assert.equal(deps.state.snapshots.filter((s) => s.walletId === WALLET_A).length, 0);
  });
});

test('engine: discoverNftApprovals dedupes pairs and ignores revoked operators', async () => {
  const { ethers } = require('ethers');
  const { __testables, CHAINS } = require('../server/pulseEngine');
  const APPROVAL_FOR_ALL_TOPIC = ethers.id('ApprovalForAll(address,address,bool)');
  const owner = WALLET_A;
  const collection = '0x' + 'cc'.repeat(20);
  const operatorActive = '0x' + '11'.repeat(20);
  const operatorRevoked = '0x' + '22'.repeat(20);

  const nftIface = new ethers.Interface([
    'function isApprovedForAll(address,address) view returns (bool)',
    'function name() view returns (string)'
  ]);

  function decodeCall(data) {
    return nftIface.parseTransaction({ data });
  }

  const provider = {
    async getBlockNumber() { return 1_000_000; },
    async getLogs() {
      const ownerTopic = ethers.zeroPadValue(owner, 32);
      // Three logs: same (collection, operatorActive) seen twice, and one for operatorRevoked.
      return [
        { address: collection, topics: [APPROVAL_FOR_ALL_TOPIC, ownerTopic, ethers.zeroPadValue(operatorActive, 32)], data: '0x' + '0'.padStart(64, '0'), blockNumber: 100 },
        { address: collection, topics: [APPROVAL_FOR_ALL_TOPIC, ownerTopic, ethers.zeroPadValue(operatorActive, 32)], data: '0x' + '1'.padStart(64, '0'), blockNumber: 200 },
        { address: collection, topics: [APPROVAL_FOR_ALL_TOPIC, ownerTopic, ethers.zeroPadValue(operatorRevoked, 32)], data: '0x' + '0'.padStart(64, '0'), blockNumber: 300 }
      ];
    },
    async call(req) {
      const parsed = decodeCall(req.data);
      if (parsed.name === 'isApprovedForAll') {
        const [, op] = parsed.args;
        const approved = ethers.getAddress(op).toLowerCase() === operatorActive.toLowerCase();
        return nftIface.encodeFunctionResult('isApprovedForAll', [approved]);
      }
      if (parsed.name === 'name') {
        return nftIface.encodeFunctionResult('name', ['CryptoTestPunks']);
      }
      throw new Error('unexpected call ' + parsed.name);
    }
  };

  const spec = CHAINS[1];
  const results = await __testables.discoverNftApprovals(provider, spec, owner);
  assert.equal(results.length, 1, 'revoked operator should be filtered out');
  assert.equal(results[0].kind, 'nft');
  assert.equal(results[0].approvedForAll, true);
  assert.equal(results[0].token, 'CryptoTestPunks');
  assert.equal(results[0].spenderAddress.toLowerCase(), operatorActive.toLowerCase());
});

test('engine: detectRecurring classifies a 30-day cadence as monthly subscription', async () => {
  const { ethers } = require('ethers');
  const { __testables, CHAINS } = require('../server/pulseEngine');
  const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)');
  const owner = WALLET_A;
  const counterparty = '0x' + 'aa'.repeat(20);
  const tokenAddress = ethers.getAddress('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'); // USDC mainnet
  const SECONDS_PER_DAY = 86400;
  // 4 transfers ~30 days apart → median interval 30d, low CV → "monthly subscription"
  const blockTimes = {
    900_000: 1_700_000_000,
    925_000: 1_700_000_000 + 30 * SECONDS_PER_DAY,
    950_000: 1_700_000_000 + 60 * SECONDS_PER_DAY,
    975_000: 1_700_000_000 + 90 * SECONDS_PER_DAY
  };

  const ownerTopic = ethers.zeroPadValue(owner, 32);
  const cpTopic = ethers.zeroPadValue(counterparty, 32);
  const amountHex = (10n * 10n ** 6n).toString(16).padStart(64, '0'); // 10 USDC each

  const provider = {
    async getBlockNumber() { return 1_000_000; },
    async getLogs() {
      return Object.keys(blockTimes).map((bn) => ({
        address: tokenAddress,
        topics: [TRANSFER_TOPIC, ownerTopic, cpTopic],
        data: '0x' + amountHex,
        blockNumber: Number(bn)
      }));
    },
    async getBlock(n) {
      return { number: n, timestamp: blockTimes[n] };
    },
    async call() {
      // Curated tokens already known; should not be called for USDC.
      throw new Error('no contract calls expected');
    }
  };

  const spec = CHAINS[1];
  const findings = await __testables.detectRecurring(provider, spec, owner);
  assert.equal(findings.length, 1);
  const f = findings[0];
  assert.equal(f.token, 'USDC');
  assert.equal(f.cadence, 'monthly');
  assert.equal(f.classification, 'subscription');
  assert.equal(f.count, 4);
  assert.ok(f.confidence > 0.6);
});

test('engine: detectRecurring classifies an irregular pattern as worth_reviewing or emerging', async () => {
  const { ethers } = require('ethers');
  const { __testables, CHAINS } = require('../server/pulseEngine');
  const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)');
  const owner = WALLET_A;
  const counterparty = '0x' + 'bb'.repeat(20);
  const tokenAddress = ethers.getAddress('0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48');
  const ownerTopic = ethers.zeroPadValue(owner, 32);
  const cpTopic = ethers.zeroPadValue(counterparty, 32);
  const amountHex = (5n * 10n ** 6n).toString(16).padStart(64, '0');

  // Highly irregular: 1d, 60d, 5d intervals.
  const blockTimes = {
    900_000: 1_700_000_000,
    901_000: 1_700_000_000 + 1 * 86400,
    961_000: 1_700_000_000 + 61 * 86400,
    962_000: 1_700_000_000 + 66 * 86400
  };

  const provider = {
    async getBlockNumber() { return 1_000_000; },
    async getLogs() {
      return Object.keys(blockTimes).map((bn) => ({
        address: tokenAddress,
        topics: [TRANSFER_TOPIC, ownerTopic, cpTopic],
        data: '0x' + amountHex,
        blockNumber: Number(bn)
      }));
    },
    async getBlock(n) { return { number: n, timestamp: blockTimes[n] }; },
    async call() { throw new Error('no contract calls expected'); }
  };

  const findings = await __testables.detectRecurring(provider, CHAINS[1], owner);
  assert.equal(findings.length, 1);
  assert.notEqual(findings[0].classification, 'subscription');
});

test('engine: computeScores penalises NFT setApprovalForAll harder than ERC-20 unlimited', () => {
  const { __testables } = require('../server/pulseEngine');
  const erc20Score = __testables.computeScores({
    allowances: [{ kind: 'erc20', unlimited: true }],
    exposures: [{ normalized: 1.5 }],
    recurring: [],
    previous: null
  });
  const nftScore = __testables.computeScores({
    allowances: [{ kind: 'nft', approvedForAll: true, unlimited: true }],
    exposures: [{ normalized: 1.5 }],
    recurring: [],
    previous: null
  });
  assert.ok(
    nftScore.connections < erc20Score.connections,
    `expected NFT setApprovalForAll to score lower than ERC-20 unlimited (${nftScore.connections} vs ${erc20Score.connections})`
  );
});

test('alerts runner detects new unlimited approvals and emails the owner', async () => {
  const { ethers } = require('ethers');
  const { createAlertsRunner } = require('../server/alerts');
  const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)');
  const APPROVAL_FOR_ALL_TOPIC = ethers.id('ApprovalForAll(address,address,bool)');

  // A minimal in-memory provider that satisfies what scanWallet calls.
  const fakeProvider = {
    async getBlockNumber() {
      return 1_000_000;
    },
    async getLogs({ topics }) {
      const topic0 = topics[0];
      // Owner is WALLET_A, padded
      const ownerTopic = ethers.zeroPadValue(WALLET_A, 32);
      if (topics[1] !== ownerTopic) return [];
      const spender = '0x' + '11'.repeat(20);
      const spenderTopic = ethers.zeroPadValue(spender, 32);
      if (topic0 === APPROVAL_TOPIC) {
        // One unlimited ERC-20 approval: value > 10^30
        const huge = (10n ** 32n).toString(16).padStart(64, '0');
        return [
          {
            address: '0x' + 'aa'.repeat(20),
            topics: [APPROVAL_TOPIC, ownerTopic, spenderTopic],
            data: '0x' + huge,
            blockNumber: 999_500
          }
        ];
      }
      if (topic0 === APPROVAL_FOR_ALL_TOPIC) {
        // One setApprovalForAll(true)
        return [
          {
            address: '0x' + 'bb'.repeat(20),
            topics: [APPROVAL_FOR_ALL_TOPIC, ownerTopic, spenderTopic],
            data: '0x' + '1'.padStart(64, '0'),
            blockNumber: 999_900
          }
        ];
      }
      return [];
    }
  };

  const deps = createMemoryDeps();
  deps.state.wallets[WALLET_A] = {
    walletId: WALLET_A,
    email: 'owner@example.com',
    plan: 'pro',
    alertsEnabled: true,
    settings: { preferredChainId: 1, snapshotFrequency: 'monthly', emailEnabled: true },
    lastAlertCheckBlockByChain: { 1: 999_000 }
  };

  const runAlerts = createAlertsRunner({
    storage: deps.storage,
    email: deps.email,
    config: deps.config,
    logger: { warn() {}, error() {}, log() {} },
    chains: { 1: { name: 'Ethereum' } },
    providerFactory: (chainId) => (chainId === 1 ? fakeProvider : null)
  });

  const db = {
    collection() {
      return {
        find() {
          return { toArray: async () => [deps.state.wallets[WALLET_A]] };
        }
      };
    }
  };

  await runAlerts(db);

  assert.equal(deps.state.emails.length, 1);
  const [, subject, body] = deps.state.emails[0];
  assert.match(subject, /Pulse approval alert/i);
  assert.match(body, /UNLIMITED ERC-20 approval/);
  assert.match(body, /setApprovalForAll/);
  assert.match(body, /revoke\.cash/);
  // Checkpoint should advance to the latest block we saw.
  assert.equal(deps.state.wallets[WALLET_A].lastAlertCheckBlockByChain[1], 1_000_000);
});

test('alerts runner deduplicates: re-running over the same logs does not re-email', async () => {
  const { ethers } = require('ethers');
  const { createAlertsRunner } = require('../server/alerts');
  const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)');
  const ownerTopic = ethers.zeroPadValue(WALLET_A, 32);
  const spender = '0x' + 'aa'.repeat(20);
  const spenderTopic = ethers.zeroPadValue(spender, 32);
  const huge = (10n ** 32n).toString(16).padStart(64, '0');

  let blockNumber = 1_000_000;
  const fakeProvider = {
    async getBlockNumber() { return blockNumber; },
    async getLogs({ topics }) {
      if (topics[0] !== APPROVAL_TOPIC) return [];
      // Same log returned in both runs. Dedupe should kick in on the second.
      return [{
        address: '0x' + 'aa'.repeat(20),
        topics: [APPROVAL_TOPIC, ownerTopic, spenderTopic],
        data: '0x' + huge,
        blockNumber: 999_500
      }];
    }
  };

  const deps = createMemoryDeps();
  deps.state.wallets[WALLET_A] = {
    walletId: WALLET_A,
    email: 'owner@example.com',
    plan: 'pro',
    alertsEnabled: true,
    settings: { preferredChainId: 1 },
    lastAlertCheckBlockByChain: { 1: 999_000 }
  };

  const runAlerts = createAlertsRunner({
    storage: deps.storage,
    email: deps.email,
    config: deps.config,
    logger: { info() {}, warn() {}, error() {}, debug() {}, log() {} },
    chains: { 1: { name: 'Ethereum' } },
    providerFactory: () => fakeProvider
  });

  const dbStub = {
    collection() {
      return {
        find() {
          return { toArray: async () => [deps.state.wallets[WALLET_A]] };
        }
      };
    }
  };

  await runAlerts(dbStub);
  assert.equal(deps.state.emails.length, 1, 'first run should email');

  // Second run: rewind the wallet's checkpoint as if it crashed before saving.
  deps.state.wallets[WALLET_A].lastAlertCheckBlockByChain = { 1: 999_000 };
  blockNumber = 1_000_001;
  await runAlerts(dbStub);
  assert.equal(deps.state.emails.length, 1, 'second run should NOT re-email — dedupe by sent_alerts');
});

test('alerts runner skips Free wallets', async () => {
  const { createAlertsRunner } = require('../server/alerts');
  const deps = createMemoryDeps();
  deps.state.wallets[WALLET_A] = {
    walletId: WALLET_A,
    email: 'free@example.com',
    plan: 'free',
    alertsEnabled: true,
    settings: { preferredChainId: 1 }
  };
  const fakeProvider = { async getBlockNumber() { return 1; }, async getLogs() { return []; } };
  const runAlerts = createAlertsRunner({
    storage: deps.storage,
    email: deps.email,
    config: deps.config,
    logger: { warn() {}, error() {}, log() {} },
    chains: { 1: { name: 'Ethereum' } },
    providerFactory: () => fakeProvider
  });
  await runAlerts({
    collection() { return { find() { return { toArray: async () => [deps.state.wallets[WALLET_A]] }; } }; }
  });
  assert.equal(deps.state.emails.length, 0);
});

test('Sentry PII scrubber redacts wallets and emails everywhere it walks', () => {
  const { scrubPii } = require('../server/observability');
  const before = {
    user: 'owner@example.com sent funds to 0xAbCdEf0123456789aBcDef0123456789aBcDef01',
    nested: {
      msg: 'attempted by 0x1111111111111111111111111111111111111111',
      authorization: 'Bearer secrettoken',
      list: ['hello@there.com', { wallet: '0x2222222222222222222222222222222222222222' }]
    }
  };
  const after = scrubPii(before);
  assert.match(after.user, /\[email\]/);
  assert.match(after.user, /0xAbCdEf…/);
  assert.match(after.nested.msg, /0x111111…/);
  assert.equal(after.nested.authorization, '[redacted]');
  assert.match(after.nested.list[0], /\[email\]/);
  assert.match(after.nested.list[1].wallet, /0x222222…/);
  // Original untouched.
  assert.match(before.user, /owner@example\.com/);
});

test('magic-link request enforces 60s cooldown per email', async () => {
  const deps = createMemoryDeps();
  const app = createApp(deps);
  await withServer(app, async (baseUrl) => {
    const headers = {
      'Content-Type': 'application/json',
      Origin: baseUrl,
      Cookie: 'pulse_session=valid-session'
    };
    const first = await fetch(`${baseUrl}/auth/request`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'duplicate@example.com' })
    });
    assert.equal(first.status, 200);
    const second = await fetch(`${baseUrl}/auth/request`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'duplicate@example.com' })
    });
    assert.equal(second.status, 429);
    const body = await second.json();
    assert.match(body.error, /wait/i);
  });
});

test('config validator flags missing Stripe parts when secret key is set', () => {
  const { validateConfig } = require('../server/config');
  const result = validateConfig({
    appOrigin: 'https://example.com',
    rpcUrls: { 1: 'https://x' },
    stripe: { secretKey: 'sk_test_x', priceId: null, webhookSecret: null },
    anthropic: { apiKey: null },
    errorTracking: { dsn: null }
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => /STRIPE_PRICE_ID/.test(e)));
  assert.ok(result.errors.some((e) => /STRIPE_WEBHOOK_SECRET/.test(e)));
});
