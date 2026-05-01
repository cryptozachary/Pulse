#!/usr/bin/env node
// Self-host the frontend's CDN dependencies into public/vendor/, so the
// running app doesn't trust an external CDN to serve us untampered code.
//
// What this does:
//   - Copies ethers' single-file ESM bundle from node_modules to /vendor/
//   - Downloads Sentry's browser bundle from sentry-cdn (one-time, then served from us)
//   - Computes SHA-384 SRI hashes for each and writes vendor/integrity.json
//
// Run:
//   npm run vendor:frontend
//
// Run after every dep version bump or when you change Sentry version.
// Output is gitignored — re-running on each deploy is the intended flow.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const VENDOR_DIR = path.join(ROOT, 'public', 'vendor');

// ── Versions / sources ──────────────────────────────────────────────
const SENTRY_VERSION = '8.41.0';
const SENTRY_URL = `https://browser.sentry-cdn.com/${SENTRY_VERSION}/bundle.tracing.min.js`;

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function sha384(buf) {
  return 'sha384-' + crypto.createHash('sha384').update(buf).digest('base64');
}

function fetchToBuffer(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          if (redirectsLeft <= 0) return reject(new Error('too many redirects'));
          fetchToBuffer(res.headers.location, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      })
      .on('error', reject);
  });
}

async function vendorEthers() {
  const src = path.join(ROOT, 'node_modules', 'ethers', 'dist', 'ethers.js');
  if (!fs.existsSync(src)) {
    throw new Error(
      `ethers bundle not found at ${src}. Run \`npm install\` before vendoring.`
    );
  }
  const dst = path.join(VENDOR_DIR, 'ethers.esm.js');
  fs.copyFileSync(src, dst);
  const buf = fs.readFileSync(dst);
  return { name: 'ethers', file: 'ethers.esm.js', size: buf.length, integrity: sha384(buf) };
}

async function vendorSentry() {
  const dst = path.join(VENDOR_DIR, 'sentry.min.js');
  console.log(`  fetching ${SENTRY_URL}`);
  const buf = await fetchToBuffer(SENTRY_URL);
  fs.writeFileSync(dst, buf);
  return { name: 'sentry', file: 'sentry.min.js', size: buf.length, integrity: sha384(buf) };
}

async function main() {
  ensureDir(VENDOR_DIR);
  console.log(`Vendoring frontend deps → ${VENDOR_DIR}`);

  const ethersInfo = await vendorEthers();
  console.log(`  ethers: ${ethersInfo.size} bytes, ${ethersInfo.integrity}`);

  let sentryInfo = null;
  try {
    sentryInfo = await vendorSentry();
    console.log(`  sentry: ${sentryInfo.size} bytes, ${sentryInfo.integrity}`);
  } catch (err) {
    console.warn(`  sentry: SKIPPED (${err.message}) — frontend Sentry will be unavailable`);
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    ethers: {
      ...ethersInfo,
      url: '/vendor/ethers.esm.js'
    },
    sentry: sentryInfo
      ? {
          ...sentryInfo,
          version: SENTRY_VERSION,
          url: '/vendor/sentry.min.js'
        }
      : null
  };
  fs.writeFileSync(
    path.join(VENDOR_DIR, 'integrity.json'),
    JSON.stringify(manifest, null, 2)
  );
  console.log(`  integrity manifest → ${path.join(VENDOR_DIR, 'integrity.json')}`);
}

main().catch((err) => {
  console.error('vendor failed:', err.message);
  process.exit(1);
});
