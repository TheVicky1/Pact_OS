/**
 * ULID (Universally Unique Lexicographically Sortable Identifier) generator
 * and timestamp decoder.
 *
 * A ULID is a 26-character Crockford Base32 string encoding a 48-bit
 * millisecond timestamp (10 characters) followed by 80 bits of randomness
 * (16 characters). Because the timestamp is the most significant part, ULIDs
 * sort lexicographically in chronological order.
 *
 * Zero external dependencies. Canonical output is uppercase; decoding and
 * validation are case-insensitive, as in the ULID specification.
 *
 * @module src/lib/data/ulid
 */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Largest valid ULID timestamp: 2^48 - 1. */
const MAX_TIMESTAMP_MS = 281474976710655;

const TIMESTAMP_LENGTH = 10;
const ULID_LENGTH = 26;
const RANDOM_BYTES_LENGTH = 10;

/** Decode lookup accepting both upper- and lowercase Crockford characters. */
const DECODE_MAP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i += 1) {
  const char = ALPHABET.charAt(i);
  DECODE_MAP[char] = i;
  DECODE_MAP[char.toLowerCase()] = i;
}

function assertValidTimestamp(timestampMs: number): void {
  if (
    typeof timestampMs !== 'number' ||
    !Number.isInteger(timestampMs) ||
    timestampMs < 0 ||
    timestampMs > MAX_TIMESTAMP_MS
  ) {
    throw new RangeError(
      `timestampMs must be an integer in [0, ${MAX_TIMESTAMP_MS}], received ${String(timestampMs)}`,
    );
  }
}

/**
 * Encodes a millisecond timestamp as the 10-character ULID time prefix.
 *
 * @param timestampMs Integer in `[0, 281474976710655]` (2^48 - 1).
 * @throws {RangeError} If `timestampMs` is not an integer in range.
 */
export function encodeUlidTime(timestampMs: number): string {
  assertValidTimestamp(timestampMs);

  const chars = new Array<string>(TIMESTAMP_LENGTH);
  let remaining = timestampMs;
  for (let i = TIMESTAMP_LENGTH - 1; i >= 0; i -= 1) {
    chars[i] = ALPHABET.charAt(remaining % 32);
    remaining = Math.floor(remaining / 32);
  }
  return chars.join('');
}

/**
 * Returns whether the given value is a valid 26-character ULID: Crockford
 * Base32 characters only, with a leading character in `'0'` through `'7'`
 * (so the encoded timestamp fits in 48 bits). Case-insensitive.
 */
export function isValidUlid(ulid: string): boolean {
  if (typeof ulid !== 'string' || ulid.length !== ULID_LENGTH) {
    return false;
  }

  const firstCode = ulid.charCodeAt(0);
  // '0' is 48 and '7' is 55; anything above '7' would overflow 48 bits.
  if (firstCode < 48 || firstCode > 55) {
    return false;
  }

  for (let i = 0; i < ULID_LENGTH; i += 1) {
    if (DECODE_MAP[ulid.charAt(i)] === undefined) {
      return false;
    }
  }
  return true;
}

/**
 * Decodes the millisecond timestamp embedded in a ULID.
 *
 * @param ulid A valid 26-character ULID (case-insensitive).
 * @throws {RangeError} If `ulid` is not a valid ULID.
 */
export function decodeUlidTime(ulid: string): number {
  if (!isValidUlid(ulid)) {
    throw new RangeError(`Invalid ULID: ${String(ulid)}`);
  }

  let timestamp = 0;
  for (let i = 0; i < TIMESTAMP_LENGTH; i += 1) {
    timestamp = timestamp * 32 + DECODE_MAP[ulid.charAt(i)];
  }
  return timestamp;
}

/** Encodes exactly 10 random bytes (80 bits) as 16 Crockford characters. */
function encodeRandomness(randomBytes: Uint8Array): string {
  let out = '';
  let buffer = 0;
  let bits = 0;

  for (const byte of randomBytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET.charAt((buffer >>> (bits - 5)) & 31);
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }

  // 80 bits is divisible by 5, so no partial character remains.
  return out;
}

/**
 * Generates a ULID from a timestamp and randomness.
 *
 * @param timestampMs Integer in `[0, 281474976710655]`; defaults to `Date.now()`.
 * @param randomBytes Exactly 10 bytes (80 bits) of randomness; when omitted,
 *   filled with `crypto.getRandomValues`.
 * @throws {RangeError} If `timestampMs` is out of range or `randomBytes`
 *   is provided but is not exactly 10 bytes.
 */
export function generateUlid(
  timestampMs?: number,
  randomBytes?: Uint8Array,
): string {
  const timestamp = timestampMs === undefined ? Date.now() : timestampMs;
  const timePart = encodeUlidTime(timestamp);

  let bytes: Uint8Array;
  if (randomBytes === undefined) {
    bytes = new Uint8Array(RANDOM_BYTES_LENGTH);
    if (
      typeof crypto === 'undefined' ||
      typeof crypto.getRandomValues !== 'function'
    ) {
      throw new Error(
        'Secure random source (crypto.getRandomValues) is unavailable',
      );
    }
    crypto.getRandomValues(bytes);
  } else {
    if (
      !(randomBytes instanceof Uint8Array) ||
      randomBytes.length !== RANDOM_BYTES_LENGTH
    ) {
      throw new RangeError(
        `randomBytes must be a Uint8Array of exactly ${RANDOM_BYTES_LENGTH} bytes (80 bits)`,
      );
    }
    bytes = randomBytes;
  }

  return timePart + encodeRandomness(bytes);
}
