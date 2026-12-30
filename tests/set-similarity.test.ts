import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cosineSimilarity, jaccardSimilarity } from '../src/lib/analytics/set-similarity';

describe('jaccardSimilarity', () => {
  it('returns 1 when both sets are empty and 0 when only one is empty', () => {
    assert.equal(jaccardSimilarity(new Set(), new Set()), 1);
    assert.equal(jaccardSimilarity(new Set(['a']), new Set()), 0);
    assert.equal(jaccardSimilarity(new Set(), new Set(['b'])), 0);
  });

  it('computes exact and rounded overlap ratios', () => {
    assert.equal(jaccardSimilarity(new Set(['a', 'b']), new Set(['b', 'c'])), 0.3333);
    assert.equal(jaccardSimilarity(new Set([1, 2, 3]), new Set([1, 2, 3])), 1);
    assert.equal(jaccardSimilarity(new Set([1, 2]), new Set([3, 4])), 0);
    assert.equal(jaccardSimilarity(new Set(['a', 'b', 'c']), new Set(['b', 'c', 'd'])), 0.5);
  });

  it('throws TypeError for non-Set inputs', () => {
    assert.throws(
      () => jaccardSimilarity(['a'] as unknown as ReadonlySet<string>, new Set(['a'])),
      TypeError
    );
    assert.throws(
      () => jaccardSimilarity(new Set(['a']), null as unknown as ReadonlySet<string>),
      TypeError
    );
  });
});

describe('cosineSimilarity', () => {
  it('returns 0 when either vector is empty or has zero magnitude', () => {
    assert.equal(cosineSimilarity([], []), 0);
    assert.equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0);
    assert.equal(cosineSimilarity([1, 2, 3], [0, 0, 0]), 0);
  });

  it('computes identical, orthogonal, opposite, and general vector similarities', () => {
    assert.equal(cosineSimilarity([1, 2, 3], [2, 4, 6]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
    assert.equal(cosineSimilarity([1, -2], [-1, 2]), -1);
    assert.equal(cosineSimilarity([1, 2], [2, 3]), 0.9923);
  });

  it('scales extreme finite magnitudes without overflowing or underflowing', () => {
    assert.equal(cosineSimilarity([1e200], [1e200]), 1);
    assert.equal(cosineSimilarity([1e-200], [1e-200]), 1);
    assert.equal(cosineSimilarity([1e200, 1], [1, 1]), 0.7071);
  });

  it('throws TypeError for non-array inputs', () => {
    assert.throws(
      () => cosineSimilarity(new Set([1]) as unknown as readonly number[], [1]),
      TypeError
    );
    assert.throws(
      () => cosineSimilarity([1], '1' as unknown as readonly number[]),
      TypeError
    );
  });

  it('throws RangeError for mismatched lengths or non-finite values', () => {
    assert.throws(() => cosineSimilarity([1, 2], [1]), RangeError);
    assert.throws(() => cosineSimilarity([Number.NaN, 1], [1, 1]), RangeError);
    assert.throws(() => cosineSimilarity([1, 1], [1, Number.POSITIVE_INFINITY]), RangeError);
    assert.throws(() => cosineSimilarity([Number.NEGATIVE_INFINITY], [1]), RangeError);
  });
});
