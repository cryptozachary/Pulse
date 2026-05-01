const { ethers } = require('ethers');
const defaultStorage = require('./storage');
const defaultEmail = require('./email');
const defaultConfig = require('./config');
const { CHAINS } = require('./pulseEngine');
const { createLogger } = require('./logger');

const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)');
const APPROVAL_FOR_ALL_TOPIC = ethers.id('ApprovalForAll(address,address,bool)');

const UNLIMITED_THRESHOLD_DECIMALS = 18;
// Treat anything > 10^20 (100 of a 18-decimal token, or tiny for stables we
// bump the threshold per-token via decimals lookup — but for the alert loop
// it's fine to be conservative: any value above 10^30 is overwhelmingly
// unlimited, any setApprovalForAll(true) is always unlimited).
const RAW_UNLIMITED_THRESHOLD = 10n ** 30n;

// Per-chain cap on how far back a single alerts run will scan, even if the
// wallet's lastAlertCheckBlockByChain is much older. Prevents one stale
// wallet from generating a multi-million-block getLogs request that the RPC
// rejects (or charges heavily for).
const MAX_ALERT_BLOCK_WINDOW = {
  1: 50_000,        // ETH ~7 days
  10: 200_000,      // OP ~2.5 days
  137: 500_000,     // Polygon ~12 days
  324: 250_000,     // zkSync ~4 days
  8453: 200_000,    // Base ~2.5 days
  42161: 2_000_000  // Arbitrum (~5 days at 0.25s blocks)
};
const DEFAULT_MAX_BLOCK_WINDOW = 100_000;

function walletForWalletIdCompat(wallet) {
  // `walletId` is authoritative; older docs may use `wallet` as the key.
  return wallet.walletId || wallet.wallet || null;
}

function createAlertsRunner(deps = {}) {
  const storage = deps.storage || defaultStorage;
  const email = deps.email || defaultEmail;
  const config = deps.config || defaultConfig;
  const logger = deps.logger || createLogger();
  const chains = deps.chains || CHAINS;
  const rpcUrls = deps.rpcUrls || config.rpcUrls;

  // Pluggable for tests — real callers don't need to set this.
  const providerFor = deps.providerFactory || ((chainId) => {
    const url = rpcUrls[chainId];
    if (!url) return null;
    return new ethers.JsonRpcProvider(url);
  });

  async function scanWallet(walletDoc) {
    const walletId = walletForWalletIdCompat(walletDoc);
    if (!walletId) return;
    const chainId = Number((walletDoc.settings || {}).preferredChainId);
    if (!chainId || !chains[chainId]) return;
    const provider = providerFor(chainId);
    if (!provider) return;

    const latestBlock = Number(await provider.getBlockNumber());
    const lastByChain = walletDoc.lastAlertCheckBlockByChain || {};
    const cap = MAX_ALERT_BLOCK_WINDOW[chainId] || DEFAULT_MAX_BLOCK_WINDOW;
    const stored = Number(lastByChain[chainId] || latestBlock - 500);
    // Clamp the lookback window so we never request more than `cap` blocks
    // even if the wallet's checkpoint is ancient (e.g. alerts were off for weeks).
    const fromBlock = Math.max(stored, latestBlock - cap, 0);
    if (fromBlock >= latestBlock) return;

    let erc20Logs = [];
    let nftLogs = [];
    try {
      [erc20Logs, nftLogs] = await Promise.all([
        provider.getLogs({
          fromBlock,
          toBlock: latestBlock,
          topics: [APPROVAL_TOPIC, ethers.zeroPadValue(walletId, 32)]
        }),
        provider.getLogs({
          fromBlock,
          toBlock: latestBlock,
          topics: [APPROVAL_FOR_ALL_TOPIC, ethers.zeroPadValue(walletId, 32)]
        })
      ]);
    } catch (err) {
      logger.warn('alerts getLogs failed', { wallet: walletId, error: err.message });
      return;
    }

    const candidates = [];

    for (const log of erc20Logs) {
      const value = BigInt(log.data);
      if (value > RAW_UNLIMITED_THRESHOLD) {
        const spender = ethers.getAddress('0x' + log.topics[2].slice(26));
        candidates.push({
          kind: 'erc20_unlimited',
          token: ethers.getAddress(log.address),
          spender,
          block: log.blockNumber
        });
      }
    }

    for (const log of nftLogs) {
      // `approved` bool is in data; non-zero means true
      const approved = BigInt(log.data) !== 0n;
      if (!approved) continue;
      const operator = ethers.getAddress('0x' + log.topics[2].slice(26));
      candidates.push({
        kind: 'nft_approve_all',
        contract: ethers.getAddress(log.address),
        operator,
        block: log.blockNumber
      });
    }

    // Dedupe via a unique-keyed `sent_alerts` collection — survives crashes
    // and prevents the "alert email then crash before checkpoint write"
    // re-send. The key is deterministic for a given log event.
    const flagged = [];
    for (const c of candidates) {
      const key =
        c.kind === 'erc20_unlimited'
          ? `erc20:${chainId}:${walletId.toLowerCase()}:${c.token.toLowerCase()}:${c.spender.toLowerCase()}:${c.block}`
          : `nft:${chainId}:${walletId.toLowerCase()}:${c.contract.toLowerCase()}:${c.operator.toLowerCase()}:${c.block}`;
      try {
        const first = await storage.tryRecordAlertOnce(key);
        if (first) flagged.push(c);
      } catch (err) {
        logger.warn('alerts dedupe failed; skipping finding', {
          wallet: walletId,
          error: err.message
        });
      }
    }

    const nextCheckBlockByChain = { ...lastByChain, [chainId]: latestBlock };

    if (flagged.length && walletDoc.email) {
      const spec = chains[chainId];
      const lines = flagged.slice(0, 10).map((f) => {
        if (f.kind === 'erc20_unlimited') {
          return `• New UNLIMITED ERC-20 approval to ${f.spender.slice(0, 10)}… (token ${f.token.slice(0, 10)}…)`;
        }
        return `• New setApprovalForAll → ${f.operator.slice(0, 10)}… on NFT contract ${f.contract.slice(0, 10)}…`;
      });
      const revokeUrl = `https://revoke.cash/address/${walletId}?chainId=${chainId}`;
      const body = [
        `Pulse detected ${flagged.length} new high-risk approval${flagged.length > 1 ? 's' : ''} on your ${spec.name} wallet.`,
        '',
        ...lines,
        '',
        `If any of these are unfamiliar, revoke immediately: ${revokeUrl}`,
        `Or open Pulse: ${config.baseUrl}/`
      ].join('\n');
      try {
        await email.sendEmail(walletDoc.email, 'Pulse approval alert', body);
      } catch (err) {
        logger.warn('alerts email failed', { wallet: walletId, error: err.message });
      }
    }

    await storage.updateAlertState(walletId, {
      lastAlertCheck: new Date(),
      lastAlertCheckBlockByChain: nextCheckBlockByChain
    });
  }

  return async function runAlerts(db) {
    const walletDocs = await db
      .collection('wallets')
      .find({ alertsEnabled: true })
      .toArray();

    for (const wallet of walletDocs) {
      if (wallet.plan !== 'pro') continue;
      if (!wallet.email) continue;
      try {
        await scanWallet(wallet);
      } catch (err) {
        logger.warn('alerts scan error', {
          wallet: walletForWalletIdCompat(wallet),
          error: err.message
        });
      }
    }
  };
}

const runAlerts = createAlertsRunner();

if (require.main === module) {
  const { initDb, closeDb } = require('./db');
  const { withSingletonLock } = require('./jobs');
  const logger = createLogger();
  initDb()
    .then(async (db) => {
      const result = await withSingletonLock(
        db,
        { name: 'alerts:poll', ttlMs: 5 * 60 * 1000, logger },
        () => runAlerts(db)
      );
      if (result.skipped) logger.info('alerts skipped', { reason: 'lock held' });
    })
    .catch((err) => {
      logger.error('alerts runner failed', { error: err.message });
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb();
      process.exit(process.exitCode || 0);
    });
}

module.exports = { createAlertsRunner, runAlerts };
