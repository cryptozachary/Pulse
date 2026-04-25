const { ethers } = require('ethers');
const defaultStorage = require('./storage');
const defaultEmail = require('./email');
const defaultConfig = require('./config');
const { CHAINS } = require('./pulseEngine');

const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)');
const APPROVAL_FOR_ALL_TOPIC = ethers.id('ApprovalForAll(address,address,bool)');

const UNLIMITED_THRESHOLD_DECIMALS = 18;
// Treat anything > 10^20 (100 of a 18-decimal token, or tiny for stables we
// bump the threshold per-token via decimals lookup — but for the alert loop
// it's fine to be conservative: any value above 10^30 is overwhelmingly
// unlimited, any setApprovalForAll(true) is always unlimited).
const RAW_UNLIMITED_THRESHOLD = 10n ** 30n;

function walletForWalletIdCompat(wallet) {
  // `walletId` is authoritative; older docs may use `wallet` as the key.
  return wallet.walletId || wallet.wallet || null;
}

function createAlertsRunner(deps = {}) {
  const storage = deps.storage || defaultStorage;
  const email = deps.email || defaultEmail;
  const config = deps.config || defaultConfig;
  const logger = deps.logger || console;
  const chains = deps.chains || CHAINS;
  const rpcUrls = deps.rpcUrls || config.rpcUrls;

  function providerFor(chainId) {
    const url = rpcUrls[chainId];
    if (!url) return null;
    return new ethers.JsonRpcProvider(url);
  }

  async function scanWallet(walletDoc) {
    const walletId = walletForWalletIdCompat(walletDoc);
    if (!walletId) return;
    const chainId = Number((walletDoc.settings || {}).preferredChainId);
    if (!chainId || !chains[chainId]) return;
    const provider = providerFor(chainId);
    if (!provider) return;

    const latestBlock = Number(await provider.getBlockNumber());
    const lastByChain = walletDoc.lastAlertCheckBlockByChain || {};
    const fromBlock = Math.max(
      Number(lastByChain[chainId] || latestBlock - 500),
      0
    );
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
      logger.warn && logger.warn('alerts getLogs failed', walletId, err.message);
      return;
    }

    const flagged = [];

    for (const log of erc20Logs) {
      const value = BigInt(log.data);
      if (value > RAW_UNLIMITED_THRESHOLD) {
        const spender = ethers.getAddress('0x' + log.topics[2].slice(26));
        flagged.push({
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
      flagged.push({
        kind: 'nft_approve_all',
        contract: ethers.getAddress(log.address),
        operator,
        block: log.blockNumber
      });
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
        logger.warn && logger.warn('alerts email failed', walletId, err.message);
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
        logger.warn && logger.warn('alerts scan error', walletForWalletIdCompat(wallet), err.message);
      }
    }
  };
}

const runAlerts = createAlertsRunner();

if (require.main === module) {
  const { initDb } = require('./db');
  initDb()
    .then((db) => runAlerts(db))
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('alerts runner failed', err);
      process.exit(1);
    });
}

module.exports = { createAlertsRunner, runAlerts };
