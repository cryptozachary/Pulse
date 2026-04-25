const { ethers } = require('ethers');

function normalizeWallet(walletId) {
  return ethers.getAddress(walletId);
}

function normalizeEmail(email) {
  if (typeof email !== 'string') {
    throw new Error('email required');
  }
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new Error('invalid email');
  }
  return value;
}

function parseChainId(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('invalid chain id');
  }
  return parsed;
}

function parseTrigger(value, fallback = 'manual') {
  if (value === undefined || value === null || value === '') return fallback;
  const allowed = new Set(['manual', 'auto', 'cron', 'client']);
  if (!allowed.has(value)) {
    throw new Error('invalid trigger');
  }
  return value;
}

function parseSnapshotFrequency(value) {
  if (value === undefined) return undefined;
  if (!['monthly', 'manual'].includes(value)) {
    throw new Error('invalid snapshot frequency');
  }
  return value;
}

function parseOptionalBoolean(value, fieldName) {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new Error(`invalid ${fieldName}`);
  }
  return value;
}

function sanitizeSettingsPayload(payload = {}) {
  return {
    snapshotFrequency: parseSnapshotFrequency(payload.snapshotFrequency),
    emailEnabled: parseOptionalBoolean(payload.emailEnabled, 'emailEnabled'),
    preferredChainId: payload.preferredChainId === undefined ? undefined : parseChainId(payload.preferredChainId)
  };
}

function sanitizeSnapshotRunPayload(payload = {}) {
  return {
    chainId: payload.chainId === undefined ? undefined : parseChainId(payload.chainId),
    trigger: parseTrigger(payload.trigger)
  };
}

function sanitizeSnapshotPayload(payload = {}) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('snapshot payload required');
  }
  if (!payload.timestamp) {
    throw new Error('snapshot timestamp required');
  }
  if (!payload.categories || typeof payload.categories !== 'object') {
    throw new Error('snapshot categories required');
  }
  return {
    timestamp: new Date(payload.timestamp).toISOString(),
    overall: Number(payload.overall || 0),
    categories: payload.categories,
    mode: parseTrigger(payload.mode, 'client'),
    source: payload.source || 'client',
    networkName: payload.networkName || 'Unknown',
    chainId: payload.chainId === undefined ? null : parseChainId(payload.chainId),
    connections: Array.isArray(payload.connections) ? payload.connections : [],
    recurring: Array.isArray(payload.recurring) ? payload.recurring : [],
    exposures: Array.isArray(payload.exposures) ? payload.exposures : []
  };
}

function sanitizeWatchlistEntry(payload = {}) {
  const address = normalizeWallet(payload.address);
  const label = typeof payload.label === 'string' ? payload.label.trim().slice(0, 60) : '';
  return { address, label };
}

function sanitizeAlertsPayload(payload = {}) {
  return {
    alertsEnabled: parseOptionalBoolean(payload.alertsEnabled, 'alertsEnabled')
  };
}

module.exports = {
  normalizeEmail,
  normalizeWallet,
  parseChainId,
  sanitizeSettingsPayload,
  sanitizeSnapshotPayload,
  sanitizeSnapshotRunPayload,
  sanitizeWatchlistEntry,
  sanitizeAlertsPayload
};
