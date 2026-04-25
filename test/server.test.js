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
    emails: []
  };

  function ensureWallet(walletId) {
    if (!state.wallets[walletId]) {
      state.wallets[walletId] = {
        walletId,
        email: null,
        emailPending: null,
        emailVerifiedAt: null,
        plan: 'free',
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
    }
  };

  return {
    state,
    config: {
      baseUrl: 'http://localhost:4000',
      appOrigin: null,
      entitlements: { proWallets: [WALLET_A] },
      rpcUrls: {},
      rateLimit: { windowMs: 60_000, max: 500, authMax: 500, snapshotMax: 500 },
      session: { cookieName: 'pulse_session', secureCookies: false, ttlMs: 60_000 }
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
      destroySession: async () => {}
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
        timestamp: new Date('2026-04-03T12:00:00.000Z').toISOString(),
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
