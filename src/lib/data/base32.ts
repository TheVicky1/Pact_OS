export type Base32Variant = 'rfc4648' | 'crockford';

export interface Base32EncodeOptions {
    variant?: Base32Variant;
    /** Include '=' padding (applies to rfc4648; default: true for rfc4648, false for crockford). */
    padding?: boolean;
}

const RFC4648_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function getAlphabet(variant: Base32Variant): string {
    if (variant === 'rfc4648') return RFC4648_ALPHABET;
    if (variant === 'crockford') return CROCKFORD_ALPHABET;
    throw new RangeError(`Unknown Base32 variant: ${String(variant)}`);
}

export function encodeBase32(bytes: Uint8Array, options: Base32EncodeOptions = {}): string {
    if (!(bytes instanceof Uint8Array)) {
        throw new TypeError('bytes must be a Uint8Array');
    }
    const variant: Base32Variant = options.variant ?? 'rfc4648';
    const alphabet = getAlphabet(variant);
    const padding = options.padding ?? variant === 'rfc4648';

    let out = '';
    let buffer = 0;
    let bits = 0;

    for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += alphabet[(buffer >>> (bits - 5)) & 31];
            bits -= 5;
        }
        buffer &= (1 << bits) - 1;
    }
    if (bits > 0) {
        out += alphabet[(buffer << (5 - bits)) & 31];
    }

    // Padding is only defined for RFC 4648; Crockford never uses '='.
    if (padding && variant === 'rfc4648') {
        while (out.length % 8 !== 0) out += '=';
    }
    return out;
}

export function decodeBase32(encoded: string, variant: Base32Variant = 'rfc4648'): Uint8Array {
    if (typeof encoded !== 'string') {
        throw new TypeError('encoded must be a string');
    }
    const alphabet = getAlphabet(variant);

    let input = encoded;
    if (variant === 'crockford') {
        input = input
            .toUpperCase()
            .replace(/-/g, '')
            .replace(/[IL]/g, '1')
            .replace(/O/g, '0');
    } else {
        input = input.toUpperCase();
    }

    // Split data and padding. '=' may only appear as a trailing run.
    let end = input.length;
    while (end > 0 && input[end - 1] === '=') end--;
    const data = input.slice(0, end);
    const padLength = input.length - end;

    if (padLength > 0) {
        if (variant !== 'rfc4648') {
            throw new RangeError('Padding is not allowed in Crockford Base32');
        }
        if (input.length % 8 !== 0) {
            throw new RangeError('Malformed padding: length must be a multiple of 8');
        }
    }

    // A valid final quantum has 0, 2, 4, 5, or 7 data chars (never 1, 3, or 6).
    const rem = data.length % 8;
    if (rem === 1 || rem === 3 || rem === 6) {
        throw new RangeError('Invalid Base32 length');
    }
    if (padLength > 0) {
        const expectedPad = rem === 0 ? 0 : 8 - rem;
        if (padLength !== expectedPad) {
            throw new RangeError('Malformed padding');
        }
    }

    const out = new Uint8Array(Math.floor((data.length * 5) / 8));
    let buffer = 0;
    let bits = 0;
    let index = 0;

    for (let i = 0; i < data.length; i++) {
        const value = alphabet.indexOf(data[i]);
        if (value === -1) {
            throw new RangeError(`Invalid Base32 character: "${data[i]}"`);
        }
        buffer = (buffer << 5) | value;
        bits += 5;
        if (bits >= 8) {
            out[index++] = (buffer >>> (bits - 8)) & 0xff;
            bits -= 8;
        }
        buffer &= (1 << bits) - 1;
    }
    // Leftover bits (< 5 here) are discarded.
    return out;
}