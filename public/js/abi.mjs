/**
 * Minimal bounds-checked ABI encoder/decoder for TapeOut contracts.
 */

const ENC = new TextEncoder();
const DEC = new TextDecoder('utf-8', { fatal: false });
const MAX_DYNAMIC = 16 * 1024 * 1024;
const MAX_ARRAY = 100_000;

export function hexToBytes(hex) {
  const s = String(hex ?? '').startsWith('0x') ? String(hex).slice(2) : String(hex ?? '');
  if (s.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(s)) {
    throw new Error('abi: malformed hex');
  }
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes) {
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function encodeWord(n) {
  const v = BigInt(n);
  if (v < 0n || v >= 1n << 256n) throw new Error('abi: uint256 out of range');
  return v.toString(16).padStart(64, '0');
}

function encodeStatic(type, value) {
  if (type === 'address') {
    const str = String(value || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(str)) throw new Error(`abi: invalid address ${str}`);
    return str.slice(2).toLowerCase().padStart(64, '0');
  }
  if (type === 'uint256' || type === 'uint' || type === 'uint32' || type === 'uint40') {
    return encodeWord(value);
  }
  if (type === 'bool') {
    return encodeWord(value ? 1n : 0n);
  }
  if (type === 'bytes32') {
    const b = value instanceof Uint8Array ? value : hexToBytes(value);
    if (b.length !== 32) throw new Error('abi: bytes32 must be 32 bytes');
    return bytesToHex(b).slice(2);
  }
  throw new Error(`abi: unsupported static type ${type}`);
}

export function encodeCall(selector, types = [], values = []) {
  if (!/^0x[0-9a-fA-F]{8}$/.test(selector)) {
    throw new Error(`abi: invalid selector ${selector}`);
  }
  if (types.length !== values.length) {
    throw new Error('abi: argument count mismatch');
  }

  let head = '';
  let tail = '';
  const headBytes = types.length * 32;

  for (let i = 0; i < types.length; i++) {
    const t = types[i];
    const v = values[i];
    if (t === 'string' || t === 'bytes') {
      const b = t === 'string'
        ? ENC.encode(String(v ?? ''))
        : v instanceof Uint8Array
          ? v
          : hexToBytes(v ?? '0x');
      head += encodeWord(headBytes + tail.length / 2);
      const paddedHexLen = Math.ceil(b.length / 32) * 64;
      tail += encodeWord(b.length) + bytesToHex(b).slice(2).padEnd(paddedHexLen, '0');
    } else {
      head += encodeStatic(t, v);
    }
  }
  return selector.toLowerCase() + head + tail;
}

function readU256(buf, offset) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset + 32 > buf.length) {
    throw new Error('abi: read out of bounds');
  }
  let v = 0n;
  for (let i = 0; i < 32; i++) {
    v = (v << 8n) | BigInt(buf[offset + i]);
  }
  return v;
}

function toSafeOffset(n) {
  if (n > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('abi: offset overflow');
  }
  return Number(n);
}

function readDynamicBytes(buf, ptr) {
  const len = toSafeOffset(readU256(buf, ptr));
  if (len > MAX_DYNAMIC || ptr + 32 + len > buf.length) {
    throw new Error('abi: dynamic bytes out of bounds');
  }
  return buf.slice(ptr + 32, ptr + 32 + len);
}

function readField(buf, type, offset) {
  if (type === 'uint' || type === 'uint256' || type === 'uint32' || type === 'uint40') {
    return readU256(buf, offset);
  }
  if (type === 'bool') {
    const n = readU256(buf, offset);
    if (n > 1n) throw new Error('abi: invalid bool');
    return n === 1n;
  }
  if (type === 'address') {
    const n = readU256(buf, offset);
    if (n >> 160n) throw new Error('abi: non-zero upper address bits');
    return '0x' + n.toString(16).padStart(40, '0');
  }
  if (type === 'bytes32') {
    if (offset + 32 > buf.length) throw new Error('abi: bytes32 out of bounds');
    return bytesToHex(buf.subarray(offset, offset + 32));
  }
  if (type === 'bytes') {
    return readDynamicBytes(buf, toSafeOffset(readU256(buf, offset)));
  }
  if (type === 'string') {
    return DEC.decode(readDynamicBytes(buf, toSafeOffset(readU256(buf, offset))));
  }
  if (type === 'string[]') {
    const basePtr = toSafeOffset(readU256(buf, offset));
    const count = toSafeOffset(readU256(buf, basePtr));
    if (count > MAX_ARRAY) throw new Error('abi: string[] too long');
    const elemStart = basePtr + 32;
    const out = [];
    for (let i = 0; i < count; i++) {
      const itemRel = toSafeOffset(readU256(buf, elemStart + i * 32));
      out.push(DEC.decode(readDynamicBytes(buf, elemStart + itemRel)));
    }
    return out;
  }
  throw new Error(`abi: unsupported decode type ${type}`);
}

export function decodeResult(types, hex) {
  const buf = hexToBytes(hex);
  if (buf.length < types.length * 32) {
    throw new Error('abi: return payload shorter than head');
  }
  return types.map((t, idx) => readField(buf, t, idx * 32));
}
