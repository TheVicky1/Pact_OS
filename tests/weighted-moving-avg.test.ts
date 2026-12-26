import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeTrendSlope,
  calculateWeightedMovingAverage,
} from '../src/lib/analytics/weighted-moving-avg';

describe('Weighted moving average and trend', () => {
  it('weights the latest value most heavily and rounds to four places', () => {
    assert.equal(calculateWeightedMovingAverage([10, 20, 30]), 23.3333);
    assert.equal(calculateWeightedMovingAverage([30, 20, 10]), 16.6667);
  });

  it('uses all points for the slope and leaves the input unchanged', () => {
    const values = Object.freeze([1, 8, 4, 5]);
    // Sum of centered products = 4 and sum of squared offsets = 5.
    assert.deepEqual(analyzeTrendSlope(values), { wma: 4.9, slope: 0.8, direction: 'up' });
  });

  it('detects a decline across zero', () => {
    assert.deepEqual(analyzeTrendSlope([3, 1, -1]), { wma: 0.3333, slope: -2, direction: 'down' });
  });

  it('rounds a non-integral slope', () => {
    assert.equal(analyzeTrendSlope([1, 2, 3, 4, 5, 7]).slope, 1.1429);
  });

  it('returns a flat trend for a single observation and constant series', () => {
    for (const values of [[2.34567], [2.34567, 2.34567, 2.34567]]) {
      assert.deepEqual(analyzeTrendSlope(values), { wma: 2.3457, slope: 0, direction: 'flat' });
    }
  });

  it('classifies after rounding and normalizes negative zero', () => {
    for (const change of [-0.00004, 0.00004]) {
      assert.deepEqual(analyzeTrendSlope([0, change]), { wma: 0, slope: 0, direction: 'flat' });
    }
  });

  it('keeps representable results finite even when intermediate sums overflow', () => {
    assert.equal(calculateWeightedMovingAverage(Array(25).fill(Number.MAX_VALUE)), Number.MAX_VALUE);
    const { slope } = analyzeTrendSlope([0, 0, 1e308, 1e308]);
    assert.ok(Math.abs(slope / 1e308 - 0.4) < 1e-15);
  });

  it('avoids overflow at the rounded weighted-sum boundary', () => {
    const x = Number.MAX_VALUE / 3;
    assert.equal(calculateWeightedMovingAverage([x, x]), x);
    assert.deepEqual(analyzeTrendSlope([x, x]), { wma: x, slope: 0, direction: 'flat' });
  });

  it('keeps small trend differences when the middle observation is large', () => {
    for (const change of [0.0001, -0.0001]) {
      const { slope, direction } = analyzeTrendSlope([0, Number.MAX_VALUE, change]);
      assert.equal(slope, change);
      assert.equal(direction, change > 0 ? 'up' : 'down');
    }
  });

  it('rejects empty and non-finite series in both entry points', () => {
    for (const values of [[], [1, NaN], [Infinity, 3], [2, -Infinity, 4]]) {
      assert.throws(() => calculateWeightedMovingAverage(values), RangeError);
      assert.throws(() => analyzeTrendSlope(values), RangeError);
    }
  });
});
