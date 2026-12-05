/**
 * TapeOut SPEC §5 / §6 / §8 Static Purity Auditor, 24KB Chunk Planner & Calldata Builder.
 * Dual-compatible: runs in Chromium and Node.js >= 20 with zero external dependencies.
 */

import { LIMITS, XLAYER_MAINNET } from './config.mjs';
import { SEL, sha256Hex } from './crypto.mjs';
import { encodeCall, bytesToHex } from './abi.mjs';

const ENC = new TextEncoder();
const DEC = new TextDecoder('utf-8', { fatal: false });

const ATTR_RE = /\b(?:src|href|action|poster|data|formaction|background)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const SRCSET_RE = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const CSS_URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi;
const CSS_IMPORT_RE = /@import\s+(?:"([^"]*)"|'([^']*)')/gi;
const META_REFRESH_RE = /<meta[^>]+http-equiv\s*=\s*["']?refresh[^>]*content\s*=\s*["'][^"']*url=([^"'>\s]+)/gi;
const JS_NET_RE = /(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(\s*["'`]((?:https?:|wss?:|\/\/)[^"'`]+)["'`]/gi;

const MIME_BY_EXT = Object.freeze({
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  wasm: 'application/wasm',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
});

export function isExternalUrl(url) {
  const u = String(url || '').trim();
  return /^(?:https?|wss?|ftp):/i.test(u) || u.startsWith('//');
}

export function normalizeDewebPath(rawPath) {
  let p = String(rawPath ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!p) return { path: '', valid: false, reason: 'Empty path' };
  const nfc = p.normalize('NFC');
  const isNfc = p === nfc;
  const parts = nfc.split('/');
  const hasBadSeg = parts.some((seg) => seg === '' || seg === '.' || seg === '..');
  // eslint-disable-next-line no-control-regex
  const hasControl = /[\u0000-\u001f\u007f]/.test(p);
  if (hasBadSeg) return { path: nfc, valid: false, reason: 'Contains empty, ".", or ".." path segment (SPEC §6)', isNfc };
  if (hasControl) return { path: nfc, valid: false, reason: 'Contains control characters (SPEC §6)', isNfc };
  return { path: nfc, valid: isNfc, reason: isNfc ? null : 'Filename is not Unicode NFC normalized (macOS NFD)', isNfc };
}

export function detectContentType(filePath) {
  const lower = String(filePath || '').toLowerCase();
  const ext = lower.includes('.') ? lower.split('.').pop() : '';
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function isSafeContentType(ct) {
  return /^[A-Za-z0-9.+;= -]+\/[A-Za-z0-9.+;= -]+$/.test(String(ct || '').trim());
}

function collectMatches(re, text, list, where, path, fixHint) {
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (!raw) continue;
    const candidates = re === SRCSET_RE ? raw.split(',').map((s) => s.trim().split(/\s+/)[0]) : [raw];
    for (const url of candidates) {
      if (isExternalUrl(url)) {
        list.push({
          severity: 'violation',
          path,
          where,
          url,
          message: `External ${where} reference breaks 100% On-Chain Badge (SPEC §8)`,
          fix: fixHint,
        });
      }
    }
  }
}

export function scanHtmlPurity(text, path = 'index.html') {
  const issues = [];
  collectMatches(ATTR_RE, text, issues, 'html-attr', path, 'Replace CDN/external URL with a self-hosted relative ./asset path');
  collectMatches(SRCSET_RE, text, issues, 'html-srcset', path, 'Self-host responsive image sources inside the container');
  collectMatches(CSS_URL_RE, text, issues, 'inline-css', path, 'Self-host referenced font/image asset in container');
  collectMatches(CSS_IMPORT_RE, text, issues, 'inline-css', path, 'Inline CSS or import locally from ./styles.css');
  collectMatches(META_REFRESH_RE, text, issues, 'meta-refresh', path, 'Remove external <meta http-equiv="refresh"> redirect');
  return issues;
}

export function scanCssPurity(text, path = 'styles.css') {
  const issues = [];
  collectMatches(CSS_URL_RE, text, issues, 'css-url', path, 'Bundle fonts/images locally and use relative url(./...)');
  collectMatches(CSS_IMPORT_RE, text, issues, 'css-import', path, 'Inline external stylesheet locally');
  return issues;
}

export function scanJsRuntimeHints(text, path = 'app.js') {
  const warnings = [];
  JS_NET_RE.lastIndex = 0;
  let m;
  while ((m = JS_NET_RE.exec(text))) {
    warnings.push({
      severity: 'warning',
      path,
      where: 'js-runtime',
      url: m[1],
      message: 'Runtime external fetch/WebSocket detected (verify it is a blockchain RPC endpoint, or Gateway CSP will prompt users)',
      fix: 'Only call user wallet providers or whitelisted public chain RPCs in 100%-on-chain mode',
    });
  }
  return warnings;
}

export function chunkBytes(bytes, maxChunk = LIMITS.chunkBytes) {
  const arr = bytes instanceof Uint8Array ? bytes : ENC.encode(String(bytes ?? ''));
  if (arr.length === 0) return [new Uint8Array(0)];
  const chunks = [];
  for (let offset = 0; offset < arr.length; offset += maxChunk) {
    chunks.push(arr.subarray(offset, Math.min(arr.length, offset + maxChunk)));
  }
  return chunks;
}

export function estimateChunkGas(chunkLength) {
  // EVM SSTORE2 contract-code deploy cost: ~200 gas/byte + calldata + CREATE overhead + tx base
  const codeDeployGas = 200 * chunkLength;
  const calldataGas = 16 * (chunkLength + 164);
  return 75_000 + codeDeployGas + calldataGas;
}

/**
 * Audit a collection of static files: [{ path, bytes (Uint8Array|string), contentType? }]
 */
export async function auditStaticBundle(rawFiles, { gasPriceWei = 100_000_000n } = {}) {
  const fileResults = [];
  const issues = [];
  const warnings = [];
  let totalBytes = 0;
  let totalChunks = 0;
  let totalGas = 0;

  for (const item of rawFiles) {
    const rawPath = item.path || '';
    const norm = normalizeDewebPath(rawPath);
    const bytes = item.bytes instanceof Uint8Array ? item.bytes : ENC.encode(String(item.bytes ?? ''));
    const contentType = item.contentType || detectContentType(norm.path || rawPath);
    const sha256 = await sha256Hex(bytes);
    const chunks = chunkBytes(bytes, LIMITS.chunkBytes);

    if (!norm.valid) {
      issues.push({
        severity: 'violation',
        path: rawPath,
        where: 'path-spec',
        url: rawPath,
        message: norm.reason,
        fix: 'Rename using clean ASCII / Unicode NFC path with no "." or ".." segments',
      });
    }
    if (!isSafeContentType(contentType)) {
      warnings.push({
        severity: 'warning',
        path: norm.path || rawPath,
        where: 'content-type',
        url: contentType,
        message: 'Content-Type contains unsupported characters and falls back to application/octet-stream (SPEC §5.6)',
        fix: 'Use standard MIME type characters only',
      });
    }
    if (bytes.length > LIMITS.maxFileBytes || chunks.length > LIMITS.maxChunksPerFile) {
      issues.push({
        severity: 'violation',
        path: norm.path || rawPath,
        where: 'file-size',
        url: `${bytes.length} bytes`,
        message: `File exceeds TapeOut 8.4 MB (${LIMITS.maxChunksPerFile} chunk) limit`,
        fix: 'Minify, compress assets, or split large files below 8,400,000 bytes',
      });
    }

    if (/html/i.test(contentType) || /\.html?$/i.test(norm.path)) {
      issues.push(...scanHtmlPurity(DEC.decode(bytes), norm.path));
    } else if (/css/i.test(contentType) || /\.css$/i.test(norm.path)) {
      issues.push(...scanCssPurity(DEC.decode(bytes), norm.path));
    } else if (/javascript/i.test(contentType) || /\.(?:m?js)$/i.test(norm.path)) {
      warnings.push(...scanJsRuntimeHints(DEC.decode(bytes), norm.path));
    }

    let fileGas = 0;
    const chunkSizes = chunks.map((c) => {
      const g = estimateChunkGas(c.length);
      fileGas += g;
      return c.length;
    });

    totalBytes += bytes.length;
    totalChunks += chunks.length;
    totalGas += fileGas;

    fileResults.push({
      path: norm.path || rawPath,
      rawPath,
      pathValid: norm.valid,
      contentType,
      bytesLength: bytes.length,
      sha256,
      chunks,
      chunkSizes,
      chunkCount: chunks.length,
      estimatedGas: fileGas,
    });
  }

  const hasIndex = fileResults.some((f) => f.path === 'index.html');
  if (!hasIndex) {
    warnings.push({
      severity: 'warning',
      path: 'index.html',
      where: 'entrypoint',
      url: 'index.html',
      message: 'No root index.html found; set fallbackPath explicitly if deploying an SPA',
      fix: 'Include index.html at bundle root',
    });
  }

  const violationCount = issues.length;
  const purityScore = Math.max(0, 100 - violationCount * 22 - warnings.length * 4);
  const pureOnChain = violationCount === 0;
  const gasCostWei = BigInt(totalGas) * BigInt(gasPriceWei);
  const gasCostOkb = Number(gasCostWei) / 1e18;

  return {
    pureOnChain,
    purityScore,
    fileCount: fileResults.length,
    totalBytes,
    totalChunks,
    totalGas,
    gasPriceWei: BigInt(gasPriceWei).toString(),
    gasCostOkb,
    violationCount,
    warningCount: warnings.length,
    issues,
    warnings,
    files: fileResults,
  };
}

/**
 * Generate ready-to-sign SiteRegistry + DomainBinding transactions for a curated audit result.
 */
export function buildPublishTransactions({
  container,
  audit,
  fallbackPath = '',
  activationName = '',
  activationMonths = 0,
  monthlyFeeWei = 0n,
  network = XLAYER_MAINNET,
}) {
  const target = String(container || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(target)) {
    throw new Error('Container must be a valid 0x EVM address');
  }

  const txs = [];
  for (const file of audit.files) {
    const chunks = file.chunks || [new Uint8Array(0)];
    txs.push({
      step: txs.length + 1,
      contract: 'SiteRegistry',
      method: 'putFile',
      to: network.registry,
      value: '0x0',
      summary: `putFile("${file.path}", ${file.bytesLength} B, ${file.contentType})`,
      filePath: file.path,
      chunkIndex: 0,
      chunkBytes: chunks[0].length,
      estimatedGas: estimateChunkGas(chunks[0].length),
      data: encodeCall(
        SEL.putFile,
        ['address', 'string', 'string', 'bytes32', 'bytes'],
        [target, file.path, file.contentType, file.sha256, chunks[0]]
      ),
    });

    for (let idx = 1; idx < chunks.length; idx++) {
      txs.push({
        step: txs.length + 1,
        contract: 'SiteRegistry',
        method: 'appendChunk',
        to: network.registry,
        value: '0x0',
        summary: `appendChunk("${file.path}", expectIndex=${idx}, ${chunks[idx].length} B)`,
        filePath: file.path,
        chunkIndex: idx,
        chunkBytes: chunks[idx].length,
        estimatedGas: estimateChunkGas(chunks[idx].length),
        data: encodeCall(
          SEL.appendChunk,
          ['address', 'string', 'uint256', 'bytes'],
          [target, file.path, BigInt(idx), chunks[idx]]
        ),
      });
    }
  }

  if (fallbackPath) {
    txs.push({
      step: txs.length + 1,
      contract: 'SiteRegistry',
      method: 'setFallback',
      to: network.registry,
      value: '0x0',
      summary: `setFallback("${fallbackPath}")`,
      filePath: fallbackPath,
      chunkIndex: null,
      chunkBytes: 0,
      estimatedGas: 55_000,
      data: encodeCall(SEL.setFallback, ['address', 'string'], [target, fallbackPath]),
    });
  }

  if (activationName && Number(activationMonths) > 0) {
    const months = BigInt(activationMonths);
    const valueWei = months * BigInt(monthlyFeeWei);
    txs.push({
      step: txs.length + 1,
      contract: 'DomainBinding',
      method: 'bind',
      to: network.binding,
      value: '0x' + valueWei.toString(16),
      summary: `bind("${activationName}", ${months} mo, fee=${valueWei.toString()} wei)`,
      filePath: activationName,
      chunkIndex: null,
      chunkBytes: 0,
      estimatedGas: 95_000,
      data: encodeCall(SEL.bind, ['string', 'address', 'uint256'], [activationName, target, months]),
    });
  }

  return txs;
}

export const AUDIT_DEMO_PRESETS = Object.freeze({
  clean: {
    id: 'clean',
    label: '100% On-Chain Clean Site',
    description: 'Zero external URLs, NFC paths, relative assets, passes SPEC §8 badge check.',
    files: [
      {
        path: 'index.html',
        contentType: 'text/html; charset=utf-8',
        bytes: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>X Layer Telemetry Node</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <main>
    <img src="./badge.svg" alt="On-Chain Verified">
    <h1>X Layer Pure DeWEB App</h1>
    <script type="module" src="./app.js"></script>
  </main>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        contentType: 'text/css',
        bytes: `:root { font-family: system-ui, sans-serif; background: #f4f2ec; color: #111315; }
main { max-width: 720px; margin: 2rem auto; padding: 1.5rem; border: 1px solid #d7d3c8; background: #fff; }`,
      },
      {
        path: 'app.js',
        contentType: 'text/javascript',
        bytes: `export async function pingChain() { return 'xlayer:196'; }`,
      },
      {
        path: 'badge.svg',
        contentType: 'image/svg+xml',
        bytes: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="28"><rect width="120" height="28" fill="#0B6E4F"/><text x="12" y="18" fill="#fff" font-size="12">ON-CHAIN 196</text></svg>`,
      },
    ],
  },
  violations: {
    id: 'violations',
    label: 'Web2 Leaks (Fails SPEC §8)',
    description: 'Contains Google Fonts CDN, external unpkg script, CSS url(), and meta refresh.',
    files: [
      {
        path: 'index.html',
        contentType: 'text/html; charset=utf-8',
        bytes: `<!doctype html>
<html>
<head>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
  <script src="//unpkg.com/htmx.org@1.9.10"></script>
  <meta http-equiv="refresh" content="0;url=https://centralized.example.com">
</head>
<body>
  <img src="https://cdn.example.com/hero.png">
  <a href="./about.html">About</a>
</body>
</html>`,
      },
      {
        path: 'styles.css',
        contentType: 'text/css',
        bytes: `body { background-image: url("https://cdn.example.com/noise.png"); }`,
      },
      {
        path: 'app.js',
        contentType: 'text/javascript',
        bytes: 'fetch("' + 'https://' + 'tracking.example.com/collect", { method: "POST" });',
      },
    ],
  },
  multichunk: {
    id: 'multichunk',
    label: 'Multi-Chunk SPA (>24KB Split)',
    description: 'Simulates a 54 KB compiled JS bundle split across putFile + 2 appendChunk calls.',
    files: [
      {
        path: 'index.html',
        contentType: 'text/html; charset=utf-8',
        bytes: `<!doctype html><html><head><link rel="stylesheet" href="./app.css"></head><body><div id="root"></div><script type="module" src="./bundle.js"></script></body></html>`,
      },
      {
        path: 'app.css',
        contentType: 'text/css',
        bytes: `body { margin: 0; font-family: ui-monospace, monospace; background: #f4f2ec; }`,
      },
      {
        path: 'bundle.js',
        contentType: 'text/javascript',
        bytes: `// TapeForge deterministic 54KB SPA payload demo\nexport const KERNEL_VERSION = "0.2.0";\nconst BLOCK = "${'XLAYER_TAPEOUT_DEWEB_'.repeat(2550)}";\nexport default BLOCK.length;\n`,
      },
    ],
  },
});
