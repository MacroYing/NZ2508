#!/usr/bin/env node
/**
 * Pull the messages that are already live into the repository seed before a
 * build. Retinbox Web Hosting deploys the whole output directory, so without
 * this step every push would overwrite `data/annual2027.json` with the empty
 * repository seed.
 *
 * The first deployment has no `/api/messages.php` on the domain yet (404); in
 * that case the empty seed is intentionally kept. Once the site exists, any
 * failure aborts the deployment instead of silently replacing real messages.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hostConfig = JSON.parse(await readFile(resolve(root, 'rth-host.json'), 'utf8'));
const site = String(hostConfig.site || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
if (!site) throw new Error('rth-host.json is missing "site"');

const endpoint = `https://${site}/api/messages.php?t=${Date.now()}`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function fetchLive() {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
          'User-Agent': 'NZ2508-deploy-sync/1.0',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 404) return { missing: true };
      if (!response.ok) throw new Error(`live API responded HTTP ${response.status}`);
      const text = await response.text();
      try {
        return { payload: JSON.parse(text) };
      } catch {
        throw new Error('live API responded with non-JSON content');
      }
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(attempt * 1500);
    }
  }
  throw lastError;
}

const result = await fetchLive();
const seedPath = resolve(root, 'public/data/annual2027.json');
const localSeed = JSON.parse(await readFile(seedPath, 'utf8'));

if (result.missing) {
  console.log('[sync-live-data] no messages API on the live site yet — keeping the empty repository seed for the first deployment');
  process.exit(0);
}

const data = result.payload?.ok === true ? result.payload.data : result.payload;
if (!Array.isArray(data?.messages)) {
  throw new Error('live API response does not contain a messages array');
}

const next = {
  meta: {
    ...(localSeed.meta || {}),
    updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, '+00:00'),
  },
  messages: data.messages,
};
await writeFile(seedPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
console.log(`[sync-live-data] pulled ${next.messages.length} live message(s) into public/data/annual2027.json`);
