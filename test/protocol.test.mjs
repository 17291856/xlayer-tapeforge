import test from 'node:test';
import assert from 'node:assert/strict';
import { SEL, TOPIC, keccakHex, toChecksumAddress, sha256Hex } from '../public/js/crypto.mjs';
import { encodeCall, decodeResult, bytesToHex } from '../public/js/abi.mjs';
import { parseTapeInput, formatTapeName } from '../public/js/rpc.mjs';

// Official TapeKit SPEC selectors from TapeOutProtocol/TapeKit/kernel/src/selectors.js
const OFFICIAL_SELECTORS = {
  cpuCount: '0xa94da8a7',
  cpuAt: '0x4bc7cbbd',
  isCPU: '0x5f5a364f',
  accountOf: '0x0c1905e5',
  isOpened: '0x8b508494',
  token: '0xfc0c546a',
  ownerOf: '0x6352211e',
  name: '0x06fdde03',
  fileInfo: '0x6c609107',
  read: '0xccaa7afb',
  readRange: '0x15a4cae2',
  pathCount: '0xb554782b',
  pathsRange: '0xb056072c',
  fallbackPath: '0xa76c7713',
  isLive: '0xd6b062cd',
  paidUntil: '0x2110540f',
  monthlyFee: '0x8cfd3e40',
  containerPaidUntil: '0x9ebfd859',
  isContainerLive: '0xdcca979e',
};

test('Keccak-256 selectors match all 19 official TapeKit SPEC selectors + FileSet topic', () => {
  for (const [fn, expected] of Object.entries(OFFICIAL_SELECTORS)) {
    assert.equal(SEL[fn], expected, `Selector mismatch for ${fn}`);
  }
  assert.equal(
    TOPIC.FileSet,
    '0x13b9b0f05b22c496a9d9a29e7041c56c04670dc98ab327448870f18eb07b6773'
  );
  assert.equal(
    keccakHex(''),
    '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
  );
  assert.equal(
    toChecksumAddress('0x1f09daefa827f02cbb40967cc91b259763760761'),
    '0x1f09DAeFA827f02CBb40967cc91b259763760761'
  );
});

test('ABI encoder/decoder handles static and dynamic TapeOut payloads', async () => {
  const sampleBytes = new TextEncoder().encode('hello xlayer deweb');
  const digest = await sha256Hex(sampleBytes);
  const container = '0xfe3218367d05c32654cf9b60c82c39c2bef448f2';

  const calldata = encodeCall(
    SEL.putFile,
    ['address', 'string', 'string', 'bytes32', 'bytes'],
    [container, 'index.html', 'text/html; charset=utf-8', digest, sampleBytes]
  );

  assert.ok(calldata.startsWith(SEL.putFile));
  const decoded = decodeResult(
    ['address', 'string', 'string', 'bytes32', 'bytes'],
    '0x' + calldata.slice(10)
  );
  assert.equal(decoded[0], container);
  assert.equal(decoded[1], 'index.html');
  assert.equal(decoded[2], 'text/html; charset=utf-8');
  assert.equal(decoded[3], digest);
  assert.equal(bytesToHex(decoded[4]), bytesToHex(sampleBytes));
});

test('parseTapeInput resolves X Layer (area=2), BNB (no area), and container addresses', () => {
  const xl = parseTapeInput('1.2.2.tape');
  assert.equal(xl.kind, 'name');
  assert.equal(xl.tokenId, 1n);
  assert.equal(xl.area, 2);
  assert.equal(xl.cpu, 2n);
  assert.equal(xl.network.chainId, 196);
  assert.equal(formatTapeName(xl.tokenId, xl.cpu, xl.area), '1.2.2.tape');

  const xlAlt = parseTapeInput('#2@2.0/app.js');
  assert.equal(xlAlt.tokenId, 2n);
  assert.equal(xlAlt.cpu, 0n);
  assert.equal(xlAlt.path, 'app.js');

  const bnb = parseTapeInput('tape://4246.0.tape/');
  assert.equal(bnb.area, null);
  assert.equal(bnb.network.chainId, 56);
  assert.equal(formatTapeName(bnb.tokenId, bnb.cpu, bnb.area), '4246.0.tape');

  const rawAddr = parseTapeInput('0xFE3218367D05C32654CF9B60C82C39C2BEF448F2');
  assert.equal(rawAddr.kind, 'container');
  assert.equal(rawAddr.container, '0xfe3218367d05c32654cf9b60c82c39c2bef448f2');

  assert.throws(() => parseTapeInput('1.999.0.tape'), /Unknown area code/);
});
