import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BloomFilter } from '../src/lib/data/bloom-filter';

describe('BloomFilter', () => {
  it('validates constructor parameters', () => {
    assert.throws(() => new BloomFilter(0, 3), RangeError);
    assert.throws(() => new BloomFilter(-8, 3), RangeError);
    assert.throws(() => new BloomFilter(16.5, 3), RangeError);
    assert.throws(() => new BloomFilter(16, 0), RangeError);
    assert.throws(() => new BloomFilter(16, Number.NaN), RangeError);
  });

  it('reaches bit indices above 32 bits without wrapping', () => {
    const bf = new BloomFilter(2 ** 32, 3);
    assert.equal(bf.bitCount, 2 ** 32);
    const probe = (
      bf as unknown as { probeIndex(h1: bigint, h2: bigint, i: number): number }
    ).probeIndex(BigInt(1), BigInt(0xffffffff), 0);
    assert.equal(probe, 0xffffffff);
    bf.add('large-filter-item');
    assert.equal(bf.mightContain('large-filter-item'), true);
    assert.equal(bf.mightContain('not-added-item'), false);
  });

  it('validates createOptimal parameters', () => {
    assert.throws(() => BloomFilter.createOptimal(0, 0.01), RangeError);
    assert.throws(() => BloomFilter.createOptimal(10.5, 0.01), RangeError);
    assert.throws(() => BloomFilter.createOptimal(100, 0), RangeError);
    assert.throws(() => BloomFilter.createOptimal(100, 1), RangeError);
    assert.throws(() => BloomFilter.createOptimal(100, Number.NaN), RangeError);

    const bf = BloomFilter.createOptimal(100, 0.01);
    assert.ok(bf.bitCount >= 1);
    assert.ok(bf.hashCount >= 1);
  });

  it('throws TypeError for non-string items', () => {
    const bf = new BloomFilter(64, 3);
    assert.throws(() => bf.add(123 as unknown as string), TypeError);
    assert.throws(() => bf.mightContain(null as unknown as string), TypeError);
  });

  it('guarantees zero false negatives and supports clear()', () => {
    const bf = BloomFilter.createOptimal(50, 0.01);
    const items = Array.from({ length: 50 }, (_, i) => `tag:${i}`);

    for (const item of items) {
      assert.equal(bf.mightContain(item), false);
    }
    for (const item of items) {
      bf.add(item);
    }
    for (const item of items) {
      assert.equal(bf.mightContain(item), true);
    }

    bf.clear();
    for (const item of items) {
      assert.equal(bf.mightContain(item), false);
    }
  });
});
