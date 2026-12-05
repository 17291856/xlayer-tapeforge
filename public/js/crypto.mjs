/**
 * Pure-JS Ethereum Keccak-256 (0x01 padding) + WebCrypto SHA-256 helpers.
 * Runs identically in browser ES modules and Node.js >= 20 with zero dependencies.
 */

import { SIG } from './config.mjs';

const MASK64 = 0xffffffffffffffffn;

const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

const ROTC = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

// Pi permutation maps lane index (x + 5*y) -> new lane index (y + 5*((2x+3y)%5))
const PI_MAP = new Array(25);
for (let x = 0; x < 5; x++) {
  for (let y = 0; y < 5; y++) {
    const newX = y;
    const newY = (2 * x + 3 * y) % 5;
    PI_MAP[x + 5 * y] = newX + 5 * newY;
  }
}

function rotl64(val, n) {
  if (n === 0) return val;
  const shift = BigInt(n);
  return ((val << shift) | (val >> (64n - shift))) & MASK64;
}

function keccakF1600(state) {
  const c = new Array(5);
  const d = new Array(5);
  const b = new Array(25);

  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      d[x] = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
    }
    for (let i = 0; i < 25; i++) {
      state[i] ^= d[i % 5];
    }
    for (let i = 0; i < 25; i++) {
      b[PI_MAP[i]] = rotl64(state[i], ROTC[i]);
    }
    for (let y = 0; y < 5; y++) {
      const yOff = y * 5;
      for (let x = 0; x < 5; x++) {
        state[yOff + x] = b[yOff + x] ^ ((~b[yOff + ((x + 1) % 5)] & MASK64) & b[yOff + ((x + 2) % 5)]);
      }
    }
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

const UTF8_ENC = new TextEncoder();

export function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (typeof input === 'string') return UTF8_ENC.encode(input);
  throw new TypeError('keccak256: expected string or Uint8Array');
}

export function keccak256(input) {
  const msg = toBytes(input);
  const rate = 136; // 1088 bits for Keccak-256
  const state = new Array(25).fill(0n);

  const paddedLen = Math.ceil((msg.length + 1) / rate) * rate || rate;
  const padded = new Uint8Array(paddedLen);
  padded.set(msg);
  padded[msg.length] ^= 0x01; // Ethereum Keccak-256 domain padding
  padded[paddedLen - 1] ^= 0x80;

  for (let off = 0; off < paddedLen; off += rate) {
    for (let lane = 0; lane < rate / 8; lane++) {
      let val = 0n;
      const base = off + lane * 8;
      for (let byteIdx = 0; byteIdx < 8; byteIdx++) {
        val |= BigInt(padded[base + byteIdx]) << BigInt(byteIdx * 8);
      }
      state[lane] ^= val;
    }
    keccakF1600(state);
  }

  const out = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane++) {
    let val = state[lane];
    for (let byteIdx = 0; byteIdx < 8; byteIdx++) {
      out[lane * 8 + byteIdx] = Number((val >> BigInt(byteIdx * 8)) & 0xffn);
    }
  }
  return out;
}

export function keccakHex(input) {
  const bytes = keccak256(input);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function functionSelector(signature) {
  return keccakHex(signature).slice(0, 10);
}

export function toChecksumAddress(addr) {
  const clean = String(addr || '').trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{40}$/.test(clean)) {
    throw new Error(`Invalid EVM address: ${addr}`);
  }
  const hashHex = keccakHex(clean).slice(2);
  let out = '0x';
  for (let i = 0; i < 40; i++) {
    out += parseInt(hashHex[i], 16) >= 8 ? clean[i].toUpperCase() : clean[i];
  }
  return out;
}

export async function sha256Hex(input) {
  const bytes = toBytes(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return '0x' + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const SEL = Object.freeze(
  Object.fromEntries(Object.entries(SIG).map(([k, sig]) => [k, functionSelector(sig)]))
);

export const TOPIC = Object.freeze({
  FileSet: keccakHex('FileSet(address,string,uint32,bytes32,string)'),
  FileRemoved: keccakHex('FileRemoved(address,string)'),
  FallbackSet: keccakHex('FallbackSet(address,string)'),
});
