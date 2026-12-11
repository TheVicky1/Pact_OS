export type Base32Variant = 'rfc4648' | 'crockford';

export interface Base32EncodeOptions {
  variant?: Base32Variant;
  /** Include '=' padding (applies to rfc4648; default: true for rfc4648, false for crockford). */
  padding?: boolean;
}

const RFC4648_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const RFC4648_LOOKUP = new Map<string, number>();
for (let i = 0; i < RFC4648_ALPHABET.length; i++) {
  RFC4648_LOOKUP.set(RFC4648_ALPHABET[i], i);
}

const CROCKFORD_LOOKUP = new Map<string, number>();
for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
  CROCKFORD_LOOKUP.set(CROCKFORD_ALPHABET[i], i);
}
CROCKFORD_LOOKUP.set('I', 1);
CROCKFORD_LOOKUP.set('L', 1);
CROCKFORD_LOOKUP.set('O', 0);

export function encodeBase32(bytes: Uint8Array, options?: Base32EncodeOptions): string {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('bytes must be a Uint8Array');
  }

  const variant: Base32Variant = options?.variant ?? 'rfc4648';
  const alphabet = variant === 'crockford' ? CROCKFORD_ALPHABET : RFC4648_ALPHABET;
  const usePadding = options?.padding ?? variant === 'rfc4648';

  if (bytes.length === 0) {
    return '';
  }

  let output = '';
  let buffer = 0;
  let bitsLeft = 0;

  for (let i = 0; i < bytes.length; i++) {
    buffer = (buffer << 8) | bytes[i];
    bitsLeft += 8;

    while (bitsLeft >= 5) {
      const index = (buffer >>> (bitsLeft - 5)) & 0x1f;
      output += alphabet[index];
      bitsLeft -= 5;
    }
  }

  if (bitsLeft > 0) {
    const index = (buffer << (5 - bitsLeft)) & 0x1f;
    output += alphabet[index];
  }

  if (usePadding) {
    const remainder = output.length % 8;
    if (remainder !== 0) {
      output += '='.repeat(8 - remainder);
    }
  }

  return output;
}

export function decodeBase32(encoded: string, variant: Base32Variant = 'rfc4648'): Uint8Array {
  if (typeof encoded !== 'string') {
    throw new TypeError('encoded must be a string');
  }

  if (encoded.length === 0) {
    return new Uint8Array(0);
  }

  let normalized = encoded.toUpperCase();
  if (variant === 'crockford') {
    normalized = normalized.replace(/-/g, '');
  }

  // Validate and strip trailing '=' padding
  const firstPad = normalized.indexOf('=');
  if (firstPad !== -1) {
    if (variant === 'crockford') {
      throw new RangeError('Padding is not allowed in Crockford Base32');
    }
    const padPart = normalized.slice(firstPad);
    if (!/^=+$/.test(padPart)) {
      throw new RangeError('Malformed Base32 padding');
    }
    if (normalized.length % 8 !== 0) {
      throw new RangeError('Padded Base32 string length must be a multiple of 8');
    }
    normalized = normalized.slice(0, firstPad);
  }

  if (normalized.length === 0) {
    return new Uint8Array(0);
  }

  const lookup = variant === 'crockford' ? CROCKFORD_LOOKUP : RFC4648_LOOKUP;
  const output: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const val = lookup.get(ch);
    if (val === undefined) {
      throw new RangeError(`Invalid Base32 character: "${ch}"`);
    }

    buffer = (buffer << 5) | val;
    bitsLeft += 5;

    if (bitsLeft >= 8) {
      output.push((buffer >>> (bitsLeft - 8)) & 0xff);
      bitsLeft -= 8;
    }
  }

  return new Uint8Array(output);
}
