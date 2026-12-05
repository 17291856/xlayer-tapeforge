import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_DEMO_PRESETS,
  auditStaticBundle,
  buildPublishTransactions,
  chunkBytes,
  normalizeDewebPath,
} from '../public/js/auditor.mjs';
import { LIMITS } from '../public/js/config.mjs';
import { SEL } from '../public/js/crypto.mjs';

test('SPEC §8 purity auditor passes clean bundle and catches all Web2 violations', async () => {
  const cleanAudit = await auditStaticBundle(AUDIT_DEMO_PRESETS.clean.files);
  assert.equal(cleanAudit.pureOnChain, true);
  assert.equal(cleanAudit.violationCount, 0);
  assert.equal(cleanAudit.purityScore, 100);

  const dirtyAudit = await auditStaticBundle(AUDIT_DEMO_PRESETS.violations.files);
  assert.equal(dirtyAudit.pureOnChain, false);
  assert.ok(dirtyAudit.violationCount >= 5, `Expected >= 5 violations, got ${dirtyAudit.violationCount}`);
  assert.ok(dirtyAudit.warningCount >= 1, 'Expected JS runtime fetch warning');
});

test('24KB chunk planner splits >24,000 byte files into exact putFile + appendChunk calls', async () => {
  const large = new Uint8Array(60_000).fill(0x41);
  const chunks = chunkBytes(large, LIMITS.chunkBytes);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 24_000);
  assert.equal(chunks[1].length, 24_000);
  assert.equal(chunks[2].length, 12_000);

  const multiAudit = await auditStaticBundle(AUDIT_DEMO_PRESETS.multichunk.files);
  const bundle = multiAudit.files.find((f) => f.path === 'bundle.js');
  assert.equal(bundle.chunkCount, 3);

  const txs = buildPublishTransactions({
    container: '0xfe3218367d05c32654cf9b60c82c39c2bef448f2',
    audit: multiAudit,
    fallbackPath: 'index.html',
  });

  const bundleTxs = txs.filter((t) => t.filePath === 'bundle.js');
  assert.equal(bundleTxs.length, 3);
  assert.equal(bundleTxs[0].method, 'putFile');
  assert.ok(bundleTxs[0].data.startsWith(SEL.putFile));
  assert.equal(bundleTxs[1].method, 'appendChunk');
  assert.equal(bundleTxs[1].chunkIndex, 1);
  assert.ok(bundleTxs[1].data.startsWith(SEL.appendChunk));
  assert.equal(bundleTxs[2].chunkIndex, 2);
  assert.equal(txs[txs.length - 1].method, 'setFallback');
});

test('SPEC §6 path validator rejects dot traversal and non-NFC filenames', () => {
  assert.equal(normalizeDewebPath('../secret.txt').valid, false);
  assert.equal(normalizeDewebPath('docs/./index.html').valid, false);
  const nfd = 'caf\u0065\u0301.png';
  assert.equal(normalizeDewebPath(nfd).valid, false);
  assert.equal(normalizeDewebPath('assets/logo.svg').valid, true);
});
