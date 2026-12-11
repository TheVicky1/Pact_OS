import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encodeBase32, decodeBase32 } from '../src/lib/data/base32.js';

describe('base32', () => {
  it('encodes and decodes RFC 4648 test vectors', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    assert.equal(encodeBase32(enc('')), '');
    assert.equal(encodeBase32(enc('f')), 'MY======');
    assert.equal(encodeBase32(enc('fo')), 'MZXQ====');
    assert.equal(encodeBase32(enc('foo')), 'MZXW6===');
    assert.equal(encodeBase32(enc('foob')), 'MZXW6YQ=');
    assert.equal(encodeBase32(enc('fooba')), 'MZXW6YTB');
    assert.equal(encodeBase32(enc('foobar')), 'MZXW6YTBOI======');

    assert.deepEqual(decodeBase32('MZXW6YTBOI======'), enc('foobar'));
    assert.deepEqual(decodeBase32('mzxw6ytboi', 'rfc4648'), enc('foobar'));
  });

  it('supports unpadded RFC 4648 encoding', () => {
    const bytes = new TextEncoder().encode('foo');
    assert.equal(encodeBase32(bytes, { padding: false }), 'MZXW6');
    assert.deepEqual(decodeBase32('MZXW6'), bytes);
  });

  it('encodes and decodes Crockford Base32 with case-insensitivity, hyphens, and I/L/O mapping', () => {
    const bytes = new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0xff]);
    const encoded = encodeBase32(bytes, { variant: 'crockford' });
    assert.ok(!encoded.includes('='));
    assert.deepEqual(decodeBase32(encoded.toLowerCase(), 'crockford'), bytes);

    // Hyphens and I/L -> 1, O -> 0
    const withAmbiguous = '0123-4567-89AB-CDEF-GHJK-MNPQ-RSTV-WXYZ';
    const decoded = decodeBase32(withAmbiguous, 'crockford');
    assert.ok(decoded instanceof Uint8Array);
    assert.deepEqual(decodeBase32('iLo', 'crockford'), decodeBase32('110', 'crockford'));
  });

  it('round-trips arbitrary byte lengths', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 7, 16, 33]) {
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = (i * 37 + 13) & 0xff;
      assert.deepEqual(decodeBase32(encodeBase32(bytes, { variant: 'rfc4648' }), 'rfc4648'), bytes);
      assert.deepEqual(decodeBase32(encodeBase32(bytes, { variant: 'crockford' }), 'crockford'), bytes);
    }
  });

  it('throws on invalid inputs', () => {
    // @ts-expect-error testing runtime validation
    assert.throws(() => encodeBase32('not-uint8array'), TypeError);
    // @ts-expect-error testing runtime validation
    assert.throws(() => decodeBase32(123), TypeError);
    assert.throws(() => decodeBase32('INVALID!'), RangeError);
    assert.throws(() => decodeBase32('MY=A===='), RangeError);
  });
});
