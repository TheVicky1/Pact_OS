export interface DecodedVarint {
  value: number;
  bytesRead: number;
}

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const SEVEN = BigInt(7);
const MASK_7 = BigInt(0x7f);
const CONT_BIT = BigInt(0x80);
const MAX_SHIFT = BigInt(63);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
const MAX_ZIGZAG = MAX_SAFE * TWO + ONE;

function encodeBigIntVarint(raw: bigint): Uint8Array {
  let n = raw;
  const out: number[] = [];
  while (n >= CONT_BIT) {
    out.push(Number((n & MASK_7) | CONT_BIT));
    n >>= SEVEN;
  }
  out.push(Number(n));
  return Uint8Array.from(out);
}

function decodeBigIntVarint(
  bytes: Uint8Array,
  offset: number,
  maxAllowed: bigint
): { raw: bigint; bytesRead: number } {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('bytes must be a Uint8Array');
  }
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= bytes.length) {
    throw new RangeError('offset is out of bounds');
  }

  let result = ZERO;
  let shift = ZERO;
  let index = offset;

  while (index < bytes.length) {
    const byte = bytes[index];
    index += 1;
    result |= BigInt(byte & 0x7f) << shift;
    if (result > maxAllowed) {
      throw new RangeError('varint overflows safe integer range');
    }
    if ((byte & 0x80) === 0) {
      return { raw: result, bytesRead: index - offset };
    }
    shift += SEVEN;
    if (shift > MAX_SHIFT) {
      throw new RangeError('varint overflows safe integer range');
    }
  }

  throw new RangeError('truncated varint');
}

/**
 * Encode a non-negative safe integer using unsigned LEB128.
 */
export function encodeUnsignedVarint(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('value must be a non-negative safe integer');
  }
  return encodeBigIntVarint(BigInt(value));
}

/**
 * Decode an unsigned LEB128 varint starting at `offset` (default 0).
 */
export function decodeUnsignedVarint(bytes: Uint8Array, offset = 0): DecodedVarint {
  const { raw, bytesRead } = decodeBigIntVarint(bytes, offset, MAX_SAFE);
  return { value: Number(raw), bytesRead };
}

/**
 * Encode a signed safe integer using ZigZag mapping followed by LEB128.
 */
export function encodeSignedVarint(value: number): Uint8Array {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('value must be a safe integer');
  }
  const n = BigInt(value);
  const zigzag = n >= ZERO ? n << ONE : ((-n) << ONE) - ONE;
  return encodeBigIntVarint(zigzag);
}

/**
 * Decode a ZigZag-encoded LEB128 signed varint starting at `offset` (default 0).
 */
export function decodeSignedVarint(bytes: Uint8Array, offset = 0): DecodedVarint {
  const { raw, bytesRead } = decodeBigIntVarint(bytes, offset, MAX_ZIGZAG);
  const signed = (raw & ONE) === ZERO ? raw >> ONE : -((raw >> ONE) + ONE);
  if (signed < MIN_SAFE || signed > MAX_SAFE) {
    throw new RangeError('signed varint overflows safe integer range');
  }
  return { value: Number(signed), bytesRead };
}
