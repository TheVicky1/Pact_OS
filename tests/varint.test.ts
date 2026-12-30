import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeSignedVarint,
  decodeUnsignedVarint,
  encodeSignedVarint,
  encodeUnsignedVarint,
} from '../src/lib/data/varint';

describe('unsigned varint codec', () => {
  it('encodes small values in 1 byte and round-trips safe integers including MAX_SAFE_INTEGER', () => {
    const cases = [0, 1, 127, 128, 300, 16383, 16384, 1_000_000, Number.MAX_SAFE_INTEGER];
    for (const value of cases) {
      const encoded = encodeUnsignedVarint(value);
      if (value < 128) {
        assert.equal(encoded.length, 1);
      }
      assert.deepEqual(decodeUnsignedVarint(encoded), {
        value,
        bytesRead: encoded.length,
      });
    }
  });

  it('decodes sequentially using offset', () => {
    const a = encodeUnsignedVarint(150);
    const b = encodeUnsignedVarint(42);
    const combined = new Uint8Array([...a, ...b]);

    const first = decodeUnsignedVarint(combined, 0);
    const second = decodeUnsignedVarint(combined, first.bytesRead);
    assert.deepEqual(first, { value: 150, bytesRead: a.length });
    assert.deepEqual(second, { value: 42, bytesRead: b.length });
  });

  it('validates encode and decode inputs', () => {
    assert.throws(() => encodeUnsignedVarint(-1), RangeError);
    assert.throws(() => encodeUnsignedVarint(1.5), RangeError);
    assert.throws(() => encodeUnsignedVarint(Number.NaN), RangeError);
    assert.throws(() => decodeUnsignedVarint([0] as unknown as Uint8Array), TypeError);
    assert.throws(() => decodeUnsignedVarint(new Uint8Array([0]), -1), RangeError);
    assert.throws(() => decodeUnsignedVarint(new Uint8Array([0]), 1), RangeError);
    assert.throws(() => decodeUnsignedVarint(new Uint8Array([0x80])), RangeError);
    assert.throws(
      () => decodeUnsignedVarint(new Uint8Array(10).fill(0x80).map((v, i) => (i === 9 ? 1 : v))),
      RangeError
    );
  });
});

describe('signed ZigZag varint codec', () => {
  it('maps 0, -1, 1, -2, 2 with ZigZag encoding and round-trips safe integer limits', () => {
    assert.deepEqual([...encodeSignedVarint(0)], [0]);
    assert.deepEqual([...encodeSignedVarint(-1)], [1]);
    assert.deepEqual([...encodeSignedVarint(1)], [2]);
    assert.deepEqual([...encodeSignedVarint(-2)], [3]);
    assert.deepEqual([...encodeSignedVarint(2)], [4]);

    const cases = [
      0,
      -1,
      1,
      -64,
      63,
      -65,
      64,
      -123456,
      123456,
      Number.MIN_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER,
    ];
    for (const value of cases) {
      const encoded = encodeSignedVarint(value);
      assert.deepEqual(decodeSignedVarint(encoded), {
        value,
        bytesRead: encoded.length,
      });
    }
  });

  it('validates encode and decode inputs', () => {
    assert.throws(() => encodeSignedVarint(1.25), RangeError);
    assert.throws(() => encodeSignedVarint(Number.POSITIVE_INFINITY), RangeError);
    assert.throws(() => decodeSignedVarint('abc' as unknown as Uint8Array), TypeError);
    assert.throws(() => decodeSignedVarint(new Uint8Array([0x81])), RangeError);
    assert.throws(
      () => decodeSignedVarint(new Uint8Array(10).fill(0x80).map((v, i) => (i === 9 ? 1 : v))),
      RangeError
    );
  });
});
