#!/usr/bin/env node
/**
 * TapeForge CLI — X Layer TapeOut DeWEB Verifier, Purity Auditor & Chunk Planner.
 * Zero external dependencies. Runs on Node.js >= 20.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { XLAYER_MAINNET } from '../public/js/config.mjs';
import { createXLayerClient } from '../public/js/rpc.mjs';
import { auditStaticBundle, buildPublishTransactions } from '../public/js/auditor.mjs';

const IGNORE_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', '.cache']);

async function readDirectoryFiles(rootDir) {
  const absRoot = path.resolve(rootDir);
  const out = [];

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        await walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(absRoot, full).replace(/\\/g, '/');
        const bytes = await fs.readFile(full);
        out.push({ path: rel, bytes: new Uint8Array(bytes) });
      }
    }
  }

  await walk(absRoot);
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function printHelp() {
  console.log(`TapeForge CLI (X Layer TapeOut DeWEB Toolkit)

Commands:
  tapeforge inspect <name|container>         Inspect & SHA-256 verify an on-chain DeWEB site
  tapeforge audit <dir>                      Audit static folder for TapeKit SPEC §8 purity + 24KB chunks
  tapeforge plan <dir> --container 0x...     Build deterministic SiteRegistry putFile/appendChunk calldata JSON

Options:
  --fallback <path>     Optional SPA fallback path (e.g. index.html)
  --out <file>          Write publish transaction JSON plan to file
  --json                Machine-readable JSON output
`);
}

async function cmdInspect(target, flags) {
  if (!target) {
    console.error('Error: missing target (e.g. 1.2.2.tape, 2.2.0.tape, or 0x container)');
    process.exit(1);
  }
  const client = createXLayerClient({ network: XLAYER_MAINNET });
  const health = await client.getProtocolHealth();
  const report = await client.inspectSite(target);

  if (flags.json) {
    console.log(JSON.stringify({ health, report }, (k, v) => (k === 'textPreview' ? undefined : v), 2));
    return;
  }

  console.log(`=== TapeForge Live Proof (${report.networkName}, chainId=${report.chainId}) ===`);
  console.log(`Site        : ${report.tapeName}`);
  console.log(`Container   : ${report.container}`);
  console.log(`Processor   : #${report.cpuIndex ?? '?'} ${report.cpuName || ''} (${report.cpuAddress})`);
  console.log(`Activated   : ${report.isContainerLive ? 'YES (Live)' : 'NO (Unbound / Dev preview only)'}`);
  console.log(`Fallback    : ${report.fallbackPath || '(none)'}`);
  console.log(`RPC Quorum  : ${report.quorumStatus} | Registry Pin: ${health.pins.registryPinned ? 'VERIFIED' : 'MISMATCH'}`);
  console.log(`On-Chain 100%: ${report.pureOnChain ? 'PASS (0 external refs)' : `FAIL (${report.purityIssues.length} external refs)`}`);
  console.log(`\nFiles (${report.files.length}/${report.pathCount}):`);
  for (const f of report.files) {
    console.log(`  - ${f.path} | ${f.size} B | ${f.chunkCount} chunk(s) | ${f.contentType} | SHA-256 ${f.verification.toUpperCase()} (${f.onChainSha256})`);
  }
}

async function cmdAudit(dir, flags) {
  if (!dir) {
    console.error('Error: missing directory path (e.g. ./public)');
    process.exit(1);
  }
  const files = await readDirectoryFiles(dir);
  let gasPriceWei = 100_000_000n;
  try {
    const client = createXLayerClient({ network: XLAYER_MAINNET, timeoutMs: 4_000 });
    const gasRes = await client.callSingle('eth_gasPrice', []);
    gasPriceWei = BigInt(gasRes.result);
  } catch {
    // Offline fallback gas price estimate
  }

  const audit = await auditStaticBundle(files, { gasPriceWei });
  if (flags.json) {
    console.log(JSON.stringify({ ...audit, files: audit.files.map(({ chunks, ...rest }) => rest) }, null, 2));
  } else {
    console.log(`=== TapeForge SPEC §8 Purity & 24KB Chunk Audit (${dir}) ===`);
    console.log(`Purity Score : ${audit.purityScore}/100 | 100% On-Chain Badge: ${audit.pureOnChain ? 'PASS' : 'FAIL'}`);
    console.log(`Bundle Size  : ${audit.fileCount} files | ${audit.totalBytes.toLocaleString()} bytes | ${audit.totalChunks} chunks (24KB max)`);
    console.log(`Est. X Layer : ${audit.totalGas.toLocaleString()} gas (~${audit.gasCostOkb.toFixed(6)} OKB)`);
    if (audit.issues.length > 0) {
      console.log('\nViolations:');
      for (const iss of audit.issues) {
        console.log(`  [FAIL] ${iss.path} (${iss.where}): ${iss.url} -> ${iss.fix}`);
      }
    }
    if (audit.warnings.length > 0) {
      console.log('\nRuntime Notices:');
      for (const w of audit.warnings) {
        console.log(`  [WARN] ${w.path} (${w.where}): ${w.url}`);
      }
    }
    console.log('\nManifest:');
    for (const f of audit.files) {
      console.log(`  - ${f.path} | ${f.bytesLength} B | ${f.chunkCount} chunk(s) | ${f.contentType} | ${f.sha256}`);
    }
  }
  if (!audit.pureOnChain) process.exitCode = 2;
}

async function cmdPlan(dir, flags) {
  if (!dir || !flags.container) {
    console.error('Error: usage: tapeforge plan <dir> --container 0x... [--fallback index.html] [--out plan.json]');
    process.exit(1);
  }
  const files = await readDirectoryFiles(dir);
  const audit = await auditStaticBundle(files);
  const txs = buildPublishTransactions({
    container: flags.container,
    audit,
    fallbackPath: typeof flags.fallback === 'string' ? flags.fallback : '',
    network: XLAYER_MAINNET,
  });

  const payload = {
    network: XLAYER_MAINNET.name,
    chainId: XLAYER_MAINNET.chainId,
    registry: XLAYER_MAINNET.registry,
    container: flags.container,
    pureOnChain: audit.pureOnChain,
    purityScore: audit.purityScore,
    txCount: txs.length,
    totalEstimatedGas: txs.reduce((acc, t) => acc + t.estimatedGas, 0),
    transactions: txs,
  };

  const json = JSON.stringify(payload, null, 2);
  if (typeof flags.out === 'string') {
    await fs.writeFile(flags.out, json, 'utf8');
    console.log(`Wrote ${txs.length} transactions to ${flags.out} (Pure On-Chain: ${audit.pureOnChain})`);
  } else {
    console.log(json);
  }
}

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const [command, arg1] = positional;

  if (!command || command === 'help' || flags.help) {
    printHelp();
    return;
  }

  if (command === 'inspect') await cmdInspect(arg1, flags);
  else if (command === 'audit') await cmdAudit(arg1, flags);
  else if (command === 'plan') await cmdPlan(arg1, flags);
  else {
    console.error(`Unknown command: ${command}`);
    printHelp();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`TapeForge error: ${err.message}`);
  process.exit(1);
});
