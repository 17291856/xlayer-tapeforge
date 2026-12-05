/**
 * Verified TapeOut Protocol mainnet constants and ABI selectors.
 * Read-only contracts verified against X Layer Mainnet (chainId 196) & BNB Smart Chain (chainId 56).
 */

export const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

export const LIMITS = Object.freeze({
  chunkBytes: 24_000,
  maxChunksPerFile: 350,
  maxFileBytes: 24_000 * 350, // 8,400,000 bytes
  rangeBytes: 96 * 1024,      // 98,304 bytes
  maxManifestPaths: 5_000,
});

export const XLAYER_MAINNET = Object.freeze({
  chainId: 196,
  chainHex: '0xc4',
  key: 'xlayer',
  name: 'X Layer Mainnet',
  currency: 'OKB',
  area: 2,
  explorer: 'https://www.oklink.com/xlayer',
  factory: '0x1f09daefa827f02cbb40967cc91b259763760761',
  opener: '0x536add8f30f03b69f6fbf29d425a816a0dc50106',
  registry: '0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6',
  binding: '0x68809fd2fb343aa57d0aeb7f33defe477c9666f9',
  factorySeal: Object.freeze({
    implementation: '0xb41c1e7602eb5734be2430b72178ccb814a5293d',
    circuitBeacon: '0xf70d1ed4f62cf3780157b0b421b7e2f45bd0991c',
    circuitImplementation: '0x977f217887e085d298cb3819cdad5a0ee35f29b2',
  }),
  expectedImpl: Object.freeze({
    '0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6': Object.freeze([
      '0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f',
    ]),
    '0x68809fd2fb343aa57d0aeb7f33defe477c9666f9': Object.freeze([
      '0x5ebf29b80789e548907c707530c3c7607c4347df',
    ]),
  }),
  rpcs: Object.freeze([
    { url: 'https://rpc.xlayer.tech', operator: 'okx' },
    { url: 'https://xlayer.drpc.org', operator: 'drpc' },
    { url: 'https://xlayerrpc.okx.com', operator: 'okx' },
  ]),
});

export const BSC_MAINNET = Object.freeze({
  chainId: 56,
  chainHex: '0x38',
  key: 'bnb',
  name: 'BNB Smart Chain',
  currency: 'BNB',
  area: null,
  explorer: 'https://bscscan.com',
  factory: '0x68224f668083c29e9800be2a646d42d18cedf7e2',
  opener: '0x021745de2f42a7839d96f2d3634d0294487d81f1',
  registry: '0xd006ffdd5ae313b17729621a00999cd3c71ce5e6',
  binding: '0x861ee183de2bbe4a6ecf9d15812c123b566a3db7',
  expectedImpl: Object.freeze({
    '0xd006ffdd5ae313b17729621a00999cd3c71ce5e6': Object.freeze([
      '0x1d279d138a4d803378a7d4557c056f1bed53c261',
    ]),
    '0x861ee183de2bbe4a6ecf9d15812c123b566a3db7': Object.freeze([
      '0xaa226181a6588d3f9ac0035e5f3dbaf311039bce',
      '0x4e8684eaea48b524245b2191dee451eaa1c1ca94',
    ]),
  }),
  rpcs: Object.freeze([
    { url: 'https://bsc-dataseed.bnbchain.org', operator: 'nodereal' },
    { url: 'https://bsc-rpc.publicnode.com', operator: 'allnodes' },
  ]),
});

export const NETWORKS = Object.freeze({
  xlayer: XLAYER_MAINNET,
  bnb: BSC_MAINNET,
});

export function networkByChainId(chainId) {
  const num = Number(chainId);
  return Object.values(NETWORKS).find((n) => n.chainId === num) || null;
}

export function networkByArea(area) {
  if (area === null || area === undefined) return BSC_MAINNET;
  const num = Number(area);
  return Object.values(NETWORKS).find((n) => n.area !== null && n.area === num) || null;
}

export const LIVE_SITE_PRESETS = Object.freeze([
  { label: '1.2.2.tape (Xehemoth · Live)', target: '1.2.2.tape', note: 'X Layer CPU #2 · 2 paths · Live' },
  { label: '2.2.0.tape (OnlyTest · Live)', target: '2.2.0.tape', note: 'X Layer CPU #0 · 1 path · Live' },
  { label: '1.2.0.tape (OnlyTest · Unbound)', target: '1.2.0.tape', note: 'X Layer CPU #0 · Unactivated' },
  { label: '4246.0.tape (BNB · Official Sample)', target: '4246.0.tape', note: 'BNB Chain · Reference Site' },
]);

export const SIG = Object.freeze({
  cpuCount: 'cpuCount()',
  cpuAt: 'cpuAt(uint256)',
  isCPU: 'isCPU(address)',
  accountOf: 'accountOf(address,uint256)',
  isOpened: 'isOpened(address,uint256)',
  token: 'token()',
  ownerOf: 'ownerOf(uint256)',
  name: 'name()',
  fileInfo: 'fileInfo(address,string)',
  read: 'read(address,string)',
  readRange: 'readRange(address,string,uint256,uint256)',
  pathCount: 'pathCount(address)',
  pathsRange: 'pathsRange(address,uint256,uint256)',
  fallbackPath: 'fallbackPath(address)',
  isLive: 'isLive(string,address)',
  paidUntil: 'paidUntil(bytes32,address)',
  monthlyFee: 'monthlyFee()',
  containerPaidUntil: 'containerPaidUntil(address)',
  isContainerLive: 'isContainerLive(address)',
  // Write methods for SiteRegistry / DomainBinding
  putFile: 'putFile(address,string,string,bytes32,bytes)',
  appendChunk: 'appendChunk(address,string,uint256,bytes)',
  removeFile: 'removeFile(address,string)',
  setFallback: 'setFallback(address,string)',
  setOperator: 'setOperator(address,address,uint256)',
  bind: 'bind(string,address,uint256)',
  syncContainer: 'syncContainer(string,address)',
});
