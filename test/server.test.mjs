import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.mjs';
import { auditStaticBundle } from '../public/js/auditor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

test('Static HTTP server serves UI, health endpoint, and blocks traversal', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('TapeForge'));

    const travRes = await fetch(`${baseUrl}/..%2Fpackage.json`);
    assert.equal(travRes.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('TapeForge own public/ bundle passes SPEC §8 100% On-Chain Purity audit with 0 violations', async () => {
  const bundleFiles = [];
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) {
        bundleFiles.push({
          path: path.relative(PUBLIC_DIR, full).replace(/\\/g, '/'),
          bytes: new Uint8Array(await fs.readFile(full)),
        });
      }
    }
  }
  await walk(PUBLIC_DIR);

  const selfAudit = await auditStaticBundle(bundleFiles);
  assert.equal(selfAudit.pureOnChain, true, `Self-audit violations: ${JSON.stringify(selfAudit.issues)}`);
  assert.equal(selfAudit.violationCount, 0);
  assert.ok(selfAudit.fileCount >= 7);
});
