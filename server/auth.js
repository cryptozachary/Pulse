const crypto = require('crypto');
const { ethers } = require('ethers');
const { baseUrl, session } = require('./config');
const { normalizeWallet } = require('./validation');

const TOKEN_KIND = {
  email: 'email_magic_link',
  walletChallenge: 'wallet_challenge'
};

function buildWalletMessage(walletId, nonce) {
  return [
    'Pulse wallet sign-in',
    '',
    `Wallet: ${walletId}`,
    `Nonce: ${nonce}`,
    `URI: ${baseUrl}`
  ].join('\n');
}

function getDb() {
  return require('./db').getDb();
}

async function issueMagicLink(walletId, email) {
  const db = getDb();
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30);
  await db.collection('tokens').insertOne({ token, kind: TOKEN_KIND.email, walletId, email, expiresAt });
  return `${baseUrl}/auth/verify?token=${token}`;
}

async function consumeToken(token) {
  const db = getDb();
  const doc = await db.collection('tokens').findOne({ token });
  if (!doc) return null;
  await db.collection('tokens').deleteOne({ token });
  if (doc.expiresAt && new Date(doc.expiresAt) < new Date()) return null;
  return doc;
}

async function issueWalletChallenge(walletId) {
  const db = getDb();
  const normalizedWallet = normalizeWallet(walletId);
  const nonce = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 10);
  await db.collection('tokens').insertOne({
    token: nonce,
    kind: TOKEN_KIND.walletChallenge,
    walletId: normalizedWallet,
    expiresAt
  });
  return {
    wallet: normalizedWallet,
    nonce,
    message: buildWalletMessage(normalizedWallet, nonce),
    expiresAt: expiresAt.toISOString()
  };
}

async function verifyWalletChallenge(walletId, nonce, signature) {
  const db = getDb();
  const normalizedWallet = normalizeWallet(walletId);
  const challenge = await db.collection('tokens').findOneAndDelete({
    token: nonce,
    kind: TOKEN_KIND.walletChallenge,
    walletId: normalizedWallet
  });

  const doc = challenge.value || challenge;
  if (!doc) return null;
  if (doc.expiresAt && new Date(doc.expiresAt) < new Date()) return null;

  if (!verifyWalletSignature(normalizedWallet, nonce, signature)) return null;

  return createSession(normalizedWallet);
}

function verifyWalletSignature(walletId, nonce, signature) {
  const normalizedWallet = normalizeWallet(walletId);
  const recovered = ethers.verifyMessage(buildWalletMessage(normalizedWallet, nonce), signature);
  return normalizeWallet(recovered) === normalizedWallet;
}

async function createSession(walletId) {
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + session.ttlMs);
  await db.collection('sessions').insertOne({ sessionId, walletId, expiresAt });
  return { sessionId, walletId, expiresAt };
}

async function getSession(sessionId) {
  if (!sessionId) return null;
  const db = getDb();
  const doc = await db.collection('sessions').findOne({ sessionId });
  if (!doc) return null;
  if (doc.expiresAt && new Date(doc.expiresAt) < new Date()) {
    await db.collection('sessions').deleteOne({ sessionId });
    return null;
  }
  return doc;
}

async function destroySession(sessionId) {
  if (!sessionId) return;
  const db = getDb();
  await db.collection('sessions').deleteOne({ sessionId });
}

async function destroyAllSessionsForWallet(walletId) {
  if (!walletId) return 0;
  const db = getDb();
  const result = await db.collection('sessions').deleteMany({ walletId });
  return result.deletedCount || 0;
}

module.exports = {
  buildWalletMessage,
  consumeToken,
  createSession,
  destroySession,
  destroyAllSessionsForWallet,
  getSession,
  issueMagicLink,
  issueWalletChallenge,
  normalizeWallet,
  verifyWalletSignature,
  verifyWalletChallenge
};
