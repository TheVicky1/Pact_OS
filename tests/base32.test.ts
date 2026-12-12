import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encodeBase32, decodeBase32 } from '../src/lib/data/base32';

const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);

describe('Base32 Encoder / Decoder (base32.ts)', () => {
    describe('rfc4648 variant', () => {
        const vectors: Array<[string, string]> = [
            ['', ''],
            ['f', 'MY======'],
            ['fo', 'MZXQ===='],
            ['foo', 'MZXW6==='],
            ['foob', 'MZXW6YQ='],
            ['fooba', 'MZXW6YTB'],
            ['foobar', 'MZXW6YTBOI======'],
        ];

        it('encodes the official RFC 4648 test vectors with padding by default', () => {
            for (const [input, expected] of vectors) {
                assert.strictEqual(encodeBase32(utf8(input)), expected);
            }
        });

        it('decodes the official RFC 4648 test vectors', () => {
            for (const [input, encoded] of vectors) {
                assert.deepStrictEqual(decodeBase32(encoded), utf8(input));
            }
        });

        it('omits padding when padding is false', () => {
            assert.strictEqual(encodeBase32(utf8('f'), { padding: false }), 'MY');
            assert.strictEqual(
                encodeBase32(utf8('foobar'), { variant: 'rfc4648', padding: false }),
                'MZXW6YTBOI'
            );
        });

        it('decodes unpadded and lowercase input', () => {
            assert.deepStrictEqual(decodeBase32('MZXW6YTBOI'), utf8('foobar'));
            assert.deepStrictEqual(decodeBase32('mzxw6ytboi======'), utf8('foobar'));
        });
    });

    describe('crockford variant', () => {
        it('does not pad by default and ignores the padding option', () => {
            assert.strictEqual(encodeBase32(utf8('f'), { variant: 'crockford' }), 'CR');
            assert.strictEqual(
                encodeBase32(utf8('f'), { variant: 'crockford', padding: true }),
                'CR'
            );
            assert.strictEqual(
                encodeBase32(utf8('foobar'), { variant: 'crockford' }),
                'CSQPYRK1E8'
            );
        });

        it('decodes lowercase input and ignores hyphens', () => {
            const expected = utf8('foobar');
            assert.deepStrictEqual(decodeBase32('csqpyrk1e8', 'crockford'), expected);
            assert.deepStrictEqual(decodeBase32('CSQPY-RK1E8', 'crockford'), expected);
        });

        it('maps I/L to 1 and O to 0 on decode', () => {
            const expected = utf8('foobar');
            assert.deepStrictEqual(decodeBase32('CSQPYRKIE8', 'crockford'), expected);
            assert.deepStrictEqual(decodeBase32('CSQPYRKLE8', 'crockford'), expected);
            assert.deepStrictEqual(
                decodeBase32('0O', 'crockford'),
                decodeBase32('00', 'crockford')
            );
        });
    });

    describe('round-trips', () => {
        it('handles empty, 1-byte, 5-byte and other lengths for both variants', () => {
            const lengths = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 31, 32, 33, 255, 1024];
            for (const len of lengths) {
                const bytes = new Uint8Array(len);
                for (let i = 0; i < len; i++) bytes[i] = (i * 37 + 11) & 0xff;
                for (const variant of ['rfc4648', 'crockford'] as const) {
                    for (const padding of [true, false]) {
                        const encoded = encodeBase32(bytes, { variant, padding });
                        assert.deepStrictEqual(
                            decodeBase32(encoded, variant),
                            bytes,
                            `${variant} len=${len} padding=${padding}`
                        );
                    }
                }
            }
        });

        it('preserves every possible byte value', () => {
            const all = Uint8Array.from({ length: 256 }, (_, i) => i);
            assert.deepStrictEqual(decodeBase32(encodeBase32(all)), all);
            assert.deepStrictEqual(
                decodeBase32(encodeBase32(all, { variant: 'crockford' }), 'crockford'),
                all
            );
        });

        it('preserves leading and trailing zero bytes', () => {
            const input = Uint8Array.from([0, 0, 1, 0, 0]);
            assert.deepStrictEqual(decodeBase32(encodeBase32(input)), input);
        });

        it('losslessly encodes and decodes text', () => {
            const text = 'Pact OS High-Assurance Discipline Verification';
            const decoded = decodeBase32(encodeBase32(utf8(text)));
            assert.strictEqual(new TextDecoder().decode(decoded), text);
        });
    });

    describe('validation', () => {
        it('throws TypeError when bytes is not a Uint8Array', () => {
            assert.throws(() => encodeBase32('abc' as unknown as Uint8Array), TypeError);
            assert.throws(() => encodeBase32([1, 2, 3] as unknown as Uint8Array), TypeError);
            assert.throws(() => encodeBase32(null as unknown as Uint8Array), TypeError);
        });

        it('throws TypeError when encoded is not a string', () => {
            assert.throws(() => decodeBase32(123 as unknown as string), TypeError);
            assert.throws(() => decodeBase32(undefined as unknown as string), TypeError);
        });

        it('throws RangeError on invalid characters', () => {
            assert.throws(() => decodeBase32('MZXW1==='), RangeError);
            assert.throws(() => decodeBase32('MZXW1==='), /Invalid Base32 character: "1"/);
            assert.throws(() => decodeBase32('MZ!W6==='), RangeError);
            assert.throws(() => decodeBase32('MZ XW'), RangeError);
            assert.throws(() => decodeBase32('U', 'crockford'), RangeError);
        });

        it('throws RangeError on malformed padding', () => {
            assert.throws(() => decodeBase32('MY='), RangeError);
            assert.throws(() => decodeBase32('MY====='), RangeError);
            assert.throws(() => decodeBase32('MY======='), RangeError);
            assert.throws(() => decodeBase32('M=Y====='), RangeError);
            assert.throws(() => decodeBase32('MZXW6YTB========'), RangeError);
            assert.throws(() => decodeBase32('CR======', 'crockford'), RangeError);
        });

        it('throws RangeError on impossible encoded lengths', () => {
            assert.throws(() => decodeBase32('M'), RangeError);
            assert.throws(() => decodeBase32('MZX'), RangeError);
            assert.throws(() => decodeBase32('MZXW6Y'), RangeError);
        });
    });
});