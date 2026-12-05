/**
 * Live X Layer & BNB multi-operator JSON-RPC client for TapeOut Proof-of-Data verification.
 * Runs in both browsers (CORS-verified X Layer RPCs) and Node.js.
 */

import { IMPL_SLOT, LIMITS, XLAYER_MAINNET, networkByArea } from './config.mjs';
import { SEL, sha256Hex } from './crypto.mjs';
import { encodeCall, decodeResult } from './abi.mjs';
import { scanHtmlPurity, scanCssPurity } from './auditor.mjs';

const DEC = new TextDecoder('utf-8', { fatal: false });
const DEC_TOKEN_RE = /^(0|[1-9][0-9]*)$/;

export function parseTapeInput(raw) {
  let s = String(raw ?? '').trim();
  if (!s) throw new Error('Enter a .tape name, #ID@2.cpu, or 0x container address');
  s = s.replace(/^(web\+)?tape:\/\//i, '');

  let m;
  // #ID@cpu or #ID@area.cpu
  if ((m = s.match(/^#?([0-9]+)@(?:([0-9]+)\.)?([0-9]+)(\/.*)?$/))) {
    const tokenId = parseBoundedBigInt(m[1], 1n, 10n ** 18n, 'tokenId');
    const area = m[2] !== undefined ? Number(m[2]) : null;
    const cpu = parseBoundedBigInt(m[3], 0n, 10n ** 9n, 'cpu');
    const net = networkByArea(area);
    if (!net) throw new Error(`Unknown area code ${area} (supported: X Layer = 2, BNB = none)`);
    return { kind: 'name', tokenId, area, cpu, network: net, path: cleanRelPath(m[4]) };
  }

  // ID.cpu(.tape) or ID.area.cpu(.tape)
  if ((m = s.match(/^([0-9]+)(?:\.([0-9]+))?\.([0-9]+)(?:\.tape)?\.?(\/.*)?$/i))) {
    const tokenId = parseBoundedBigInt(m[1], 1n, 10n ** 18n, 'tokenId');
    const area = m[2] !== undefined ? Number(m[2]) : null;
    const cpu = parseBoundedBigInt(m[3], 0n, 10n ** 9n, 'cpu');
    const net = networkByArea(area);
    if (!net) throw new Error(`Unknown area code ${area} (supported: X Layer = 2, BNB = none)`);
    return { kind: 'name', tokenId, area, cpu, network: net, path: cleanRelPath(m[4]) };
  }

  // 0xcontainer
  if ((m = s.match(/^(0x[0-9a-fA-F]{40})(\/.*)?$/))) {
    return { kind: 'container', container: m[1].toLowerCase(), network: XLAYER_MAINNET, path: cleanRelPath(m[2]) };
  }

  throw new Error('Unrecognized input. Try "1.2.2.tape", "2.2.0.tape", "4246.0.tape", or a 0x container address');
}

function parseBoundedBigInt(str, min, max, label) {
  if (!DEC_TOKEN_RE.test(str)) throw new Error(`Invalid decimal ${label}: ${str}`);
  const val = BigInt(str);
  if (val < min || val > max) throw new Error(`${label} out of range: ${str}`);
  return val;
}

function cleanRelPath(rest) {
  if (!rest) return '';
  return rest.replace(/^\/+/, '').split(/[?#]/)[0];
}

export function formatTapeName(tokenId, cpu, area) {
  return area === null || area === undefined
    ? `${BigInt(tokenId)}.${BigInt(cpu)}.tape`
    : `${BigInt(tokenId)}.${Number(area)}.${BigInt(cpu)}.tape`;
}

export function createXLayerClient({ network = XLAYER_MAINNET, fetchImpl = globalThis.fetch.bind(globalThis), timeoutMs = 10_000 } = {}) {
  async function rawRpc(rpcUrl, method, params) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = Date.now();
    try {
      const res = await fetchImpl(rpcUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || `RPC error ${json.error.code}`);
      return { result: json.result, latencyMs: Date.now() - t0 };
    } finally {
      clearTimeout(timer);
    }
  }

  async function callSingle(method, params) {
    let lastErr;
    for (const node of network.rpcs) {
      try {
        const out = await rawRpc(node.url, method, params);
        return { ...out, rpcUrl: node.url, operator: node.operator };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('All RPC endpoints failed');
  }

  async function callQuorum(method, params) {
    // Query distinct operators in parallel to check Proof-of-Data agreement
    const byOperator = new Map();
    for (const node of network.rpcs) {
      if (!byOperator.has(node.operator)) byOperator.set(node.operator, node);
    }
    const probes = [...byOperator.values()];
    const settled = await Promise.all(
      probes.map(async (node) => {
        try {
          const out = await rawRpc(node.url, method, params);
          return { ok: true, operator: node.operator, url: node.url, result: out.result, latencyMs: out.latencyMs };
        } catch (err) {
          return { ok: false, operator: node.operator, url: node.url, error: err.message };
        }
      })
    );

    const successes = settled.filter((s) => s.ok);
    if (successes.length === 0) {
      throw new Error(`No ${network.name} operators responded: ${settled.map((s) => `${s.operator}:${s.error}`).join('; ')}`);
    }

    const firstVal = String(successes[0].result).toLowerCase();
    const allMatch = successes.every((s) => String(s.result).toLowerCase() === firstVal);
    return {
      result: successes[0].result,
      quorumStatus: !allMatch
        ? 'conflict'
        : successes.length >= 2
          ? 'verified-quorum'
          : 'single-operator',
      operators: settled,
    };
  }

  async function ethCall(to, data, blockTag = 'latest') {
    const res = await callSingle('eth_call', [{ to, data }, blockTag]);
    return res.result;
  }

  async function getProtocolHealth() {
    const [bnRes, gasRes, cpuHex, feeHex, regSlot, bindSlot] = await Promise.all([
      callQuorum('eth_blockNumber', []),
      callSingle('eth_gasPrice', []),
      callQuorum('eth_call', [{ to: network.factory, data: SEL.cpuCount }, 'latest']),
      callSingle('eth_call', [{ to: network.binding, data: SEL.monthlyFee }, 'latest']),
      callSingle('eth_getStorageAt', [network.registry, IMPL_SLOT, 'latest']),
      callSingle('eth_getStorageAt', [network.binding, IMPL_SLOT, 'latest']),
    ]);

    const blockNumber = Number(BigInt(bnRes.result));
    const gasPriceWei = BigInt(gasRes.result);
    const cpuCount = Number(decodeResult(['uint'], cpuHex.result)[0]);
    const monthlyFeeWei = decodeResult(['uint'], feeHex.result)[0];
    const registryImpl = '0x' + String(regSlot.result).slice(-40).toLowerCase();
    const bindingImpl = '0x' + String(bindSlot.result).slice(-40).toLowerCase();

    const registryPinned = (network.expectedImpl[network.registry] || []).includes(registryImpl);
    const bindingPinned = (network.expectedImpl[network.binding] || []).includes(bindingImpl);

    return {
      networkKey: network.key,
      networkName: network.name,
      chainId: network.chainId,
      currency: network.currency,
      blockNumber,
      gasPriceWei: gasPriceWei.toString(),
      gasPriceGwei: (Number(gasPriceWei) / 1e9).toFixed(4),
      cpuCount,
      monthlyFeeWei: monthlyFeeWei.toString(),
      monthlyFeeOkb: (Number(monthlyFeeWei) / 1e18).toFixed(6),
      quorumStatus: cpuHex.quorumStatus,
      operators: bnRes.operators.map((op) => ({
        operator: op.operator,
        url: op.url,
        ok: op.ok,
        latencyMs: op.latencyMs ?? null,
        blockNumber: op.ok ? Number(BigInt(op.result)) : null,
        error: op.error ?? null,
      })),
      pins: {
        registryProxy: network.registry,
        registryImpl,
        registryPinned,
        bindingProxy: network.binding,
        bindingImpl,
        bindingPinned,
      },
    };
  }

  async function listProcessors(start = 0, limit = 12) {
    const countHex = await ethCall(network.factory, SEL.cpuCount);
    const total = Number(decodeResult(['uint'], countHex)[0]);
    const end = Math.min(total, start + limit);
    const items = [];
    for (let i = start; i < end; i++) {
      const cpuHex = await ethCall(network.factory, encodeCall(SEL.cpuAt, ['uint256'], [BigInt(i)]));
      const [cpuAddress] = decodeResult(['address'], cpuHex);
      let name = '';
      try {
        const nameHex = await ethCall(cpuAddress, SEL.name);
        [name] = decodeResult(['string'], nameHex);
      } catch {
        name = '(unnamed)';
      }
      items.push({ index: i, address: cpuAddress, name });
    }
    return { total, start, items };
  }

  async function inspectSite(rawInput) {
    const parsed = typeof rawInput === 'string' ? parseTapeInput(rawInput) : rawInput;
    if (parsed.network && parsed.network.chainId !== network.chainId) {
      return createXLayerClient({ network: parsed.network, fetchImpl, timeoutMs }).inspectSite(parsed);
    }

    let cpuAddress;
    let cpuIndex = null;
    let cpuName = '';
    let tokenId;
    let container;

    if (parsed.kind === 'name') {
      cpuIndex = parsed.cpu;
      tokenId = parsed.tokenId;
      const cpuHex = await ethCall(network.factory, encodeCall(SEL.cpuAt, ['uint256'], [cpuIndex]));
      [cpuAddress] = decodeResult(['address'], cpuHex);
      const accHex = await ethCall(network.opener, encodeCall(SEL.accountOf, ['address', 'uint256'], [cpuAddress, tokenId]));
      [container] = decodeResult(['address'], accHex);
    } else if (parsed.kind === 'container') {
      container = parsed.container;
      const tokHex = await ethCall(container, SEL.token);
      const [cid, contractAddr, tid] = decodeResult(['uint', 'address', 'uint'], tokHex);
      if (Number(cid) !== network.chainId) {
        throw new Error(`Container reports chainId ${cid}, expected ${network.chainId}`);
      }
      cpuAddress = contractAddr;
      tokenId = tid;
    } else {
      throw new Error('Unsupported parsed kind');
    }

    const [nameHex, openedHex, ownerHex, pathCountQuorum, fallbackHex, liveHex, paidUntilHex] = await Promise.all([
      ethCall(cpuAddress, SEL.name).catch(() => null),
      ethCall(network.opener, encodeCall(SEL.isOpened, ['address', 'uint256'], [cpuAddress, tokenId])),
      ethCall(cpuAddress, encodeCall(SEL.ownerOf, ['uint256'], [tokenId])).catch(() => null),
      callQuorum('eth_call', [{ to: network.registry, data: encodeCall(SEL.pathCount, ['address'], [container]) }, 'latest']),
      ethCall(network.registry, encodeCall(SEL.fallbackPath, ['address'], [container])).catch(() => null),
      ethCall(network.binding, encodeCall(SEL.isContainerLive, ['address'], [container])).catch(() => null),
      ethCall(network.binding, encodeCall(SEL.containerPaidUntil, ['address'], [container])).catch(() => null),
    ]);

    cpuName = nameHex ? decodeResult(['string'], nameHex)[0] : '';
    const [isOpened] = decodeResult(['bool'], openedHex);
    const owner = ownerHex ? decodeResult(['address'], ownerHex)[0] : null;
    const pathCount = Number(decodeResult(['uint'], pathCountQuorum.result)[0]);
    const fallbackPath = fallbackHex ? decodeResult(['string'], fallbackHex)[0] : '';
    const isContainerLive = liveHex ? decodeResult(['bool'], liveHex)[0] : false;
    const paidUntilTs = paidUntilHex ? Number(decodeResult(['uint'], paidUntilHex)[0]) : 0;

    let paths = [];
    if (pathCount > 0) {
      const batchSize = Math.min(pathCount, 200);
      const pathsHex = await ethCall(
        network.registry,
        encodeCall(SEL.pathsRange, ['address', 'uint256', 'uint256'], [container, 0n, BigInt(batchSize)])
      );
      [paths] = decodeResult(['string[]'], pathsHex);
    }

    const files = [];
    const purityIssues = [];
    for (const filePath of paths.slice(0, 25)) {
      const infoHex = await ethCall(network.registry, encodeCall(SEL.fileInfo, ['address', 'string'], [container, filePath]));
      const [size, contentType, onChainSha256, updatedAt, chunkCount] = decodeResult(
        ['uint', 'string', 'bytes32', 'uint', 'uint'],
        infoHex
      );
      const sizeNum = Number(size);
      let rawBytes = new Uint8Array(0);
      if (Number(chunkCount) > 0 && sizeNum <= 256 * 1024) {
        if (sizeNum <= LIMITS.rangeBytes) {
          const readHex = await ethCall(network.registry, encodeCall(SEL.read, ['address', 'string'], [container, filePath]));
          [rawBytes] = decodeResult(['bytes'], readHex);
        } else {
          const chunks = [];
          for (let off = 0; off < sizeNum; off += LIMITS.rangeBytes) {
            const len = Math.min(LIMITS.rangeBytes, sizeNum - off);
            const segHex = await ethCall(
              network.registry,
              encodeCall(SEL.readRange, ['address', 'string', 'uint256', 'uint256'], [container, filePath, BigInt(off), BigInt(len)])
            );
            const [seg] = decodeResult(['bytes'], segHex);
            chunks.push(seg);
          }
          rawBytes = new Uint8Array(sizeNum);
          let cursor = 0;
          for (const ch of chunks) {
            rawBytes.set(ch, cursor);
            cursor += ch.length;
          }
        }
      }

      const computedSha256 = rawBytes.length > 0 ? await sha256Hex(rawBytes) : null;
      const zeroHash = '0x' + '00'.repeat(32);
      let verification = 'unread';
      if (computedSha256) {
        if (onChainSha256.toLowerCase() === zeroHash) verification = 'no-hash';
        else if (onChainSha256.toLowerCase() === computedSha256.toLowerCase()) verification = 'verified';
        else verification = 'mismatch';
      }

      const textPreview = (/html|css|javascript|json|svg|text|markdown/i.test(contentType) && rawBytes.length > 0)
        ? DEC.decode(rawBytes)
        : null;

      if (textPreview) {
        if (/html/i.test(contentType) || /\.html?$/i.test(filePath)) {
          purityIssues.push(...scanHtmlPurity(textPreview, filePath));
        } else if (/css/i.test(contentType) || /\.css$/i.test(filePath)) {
          purityIssues.push(...scanCssPurity(textPreview, filePath));
        }
      }

      files.push({
        path: filePath,
        size: sizeNum,
        contentType,
        onChainSha256,
        computedSha256,
        updatedAt: Number(updatedAt),
        chunkCount: Number(chunkCount),
        verification,
        textPreview,
      });
    }

    const tapeName = cpuIndex !== null
      ? formatTapeName(tokenId, cpuIndex, network.area)
      : `token#${tokenId}@${cpuAddress.slice(0, 8)}...`;

    return {
      networkKey: network.key,
      networkName: network.name,
      chainId: network.chainId,
      tapeName,
      tokenId: tokenId.toString(),
      cpuIndex: cpuIndex !== null ? cpuIndex.toString() : null,
      cpuAddress,
      cpuName,
      container,
      owner,
      isOpened,
      isContainerLive,
      paidUntilTs,
      fallbackPath,
      pathCount,
      quorumStatus: pathCountQuorum.quorumStatus,
      operators: pathCountQuorum.operators,
      pureOnChain: purityIssues.length === 0,
      purityIssues,
      allBytesVerified: files.length > 0 && files.every((f) => f.verification === 'verified'),
      files,
    };
  }

  return {
    network,
    callSingle,
    callQuorum,
    ethCall,
    getProtocolHealth,
    listProcessors,
    inspectSite,
  };
}
