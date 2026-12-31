import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reservoirSample } from '../src/lib/analytics/reservoir-sample.js';

function makeRng(values: readonly number[]): () => number {
  let cursor = 0;
  return () => {
    const value = values[cursor];
    cursor += 1;
    return value ?? 0.5;
  };
}

describe('reservoir-sample', () => {
  it('validates sampleSize and randomFn arguments', () => {
    assert.throws(() => reservoirSample([1, 2, 3], -1), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], 1.5), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], Number.NaN), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], Number.MAX_SAFE_INTEGER + 1), RangeError);
    assert.throws(
      () => reservoirSample([1, 2, 3], 2, 'bad' as unknown as () => number),
      TypeError
    );
  });

  it('rejects RNG outputs outside [0, 1)', () => {
    assert.throws(() => reservoirSample([1, 2, 3], 2, () => -0.01), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], 2, () => 1), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], 2, () => Number.NaN), RangeError);
    assert.throws(() => reservoirSample([1, 2, 3], 2, () => Number.POSITIVE_INFINITY), RangeError);
  });

  it('handles zero sampleSize, empty iterables, and streams <= sampleSize', () => {
    assert.deepEqual(reservoirSample([1, 2, 3], 0), []);
    assert.deepEqual(reservoirSample([], 3), []);

    const input = [10, 20, 30];
    const copied = reservoirSample(input, 5);
    assert.deepEqual(copied, [10, 20, 30]);
    assert.notEqual(copied, input);
    copied.push(99);
    assert.deepEqual(input, [10, 20, 30]);
  });

  it('applies Algorithm R deterministically with a seeded RNG', () => {
    // Stream: [a, b, c, d, e], k = 3
    // Initial reservoir: [a, b, c]
    // i=3 (d): r=0.1 -> j=floor(0.1*4)=0 -> replace index 0 => [d, b, c]
    // i=4 (e): r=0.8 -> j=floor(0.8*5)=4 -> keep => [d, b, c]
    const rng1 = makeRng([0.1, 0.8]);
    assert.deepEqual(reservoirSample(['a', 'b', 'c', 'd', 'e'], 3, rng1), ['d', 'b', 'c']);

    // i=3 (d): r=0.99 -> j=3 -> keep => [a, b, c]
    // i=4 (e): r=0.4 -> j=floor(0.4*5)=2 -> replace index 2 => [a, b, e]
    const rng2 = makeRng([0.99, 0.4]);
    assert.deepEqual(reservoirSample(['a', 'b', 'c', 'd', 'e'], 3, rng2), ['a', 'b', 'e']);
  });

  it('works with single-pass generator iterables', () => {
    function* gen() {
      yield 1;
      yield 2;
      yield 3;
      yield 4;
    }
    // i=2 (3): r=0 -> j=floor(0*3)=0 -> [3, 2]
    // i=3 (4): r=0.25 -> j=floor(0.25*4)=1 -> [3, 4]
    const sample = reservoirSample(gen(), 2, makeRng([0, 0.25]));
    assert.deepEqual(sample, [3, 4]);
  });
});
