
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateFittsTarget,
  calculateMobileThumbZoneDifficulty,
} from '../src/lib/ui/fitts-ergonomics';

describe('evaluateFittsTarget', () => {
  it('calculates difficulty using the Shannon formulation', () => {
    const result = evaluateFittsTarget({
      widthPx: 44,
      heightPx: 44,
      distancePx: 200,
    });

    const expectedID = Math.log2(200 / 44 + 1);

    assert.equal(
      result.indexOfDifficultyBits,
      Math.round(expectedID * 1_000) / 1_000,
    );
  });

  it('uses desktop mouse coefficients by default', () => {
    const result = evaluateFittsTarget({
      widthPx: 44,
      heightPx: 44,
      distancePx: 200,
    });

    const expectedID = Math.log2(200 / 44 + 1);

    assert.equal(
      result.estimatedMovementTimeMs,
      Math.round(50 + 150 * expectedID),
    );
  });

  it('uses mobile thumb coefficients when specified', () => {
    const result = evaluateFittsTarget(
      { widthPx: 44, heightPx: 44, distancePx: 200 },
      'mobile_thumb',
    );

    const expectedID = Math.log2(200 / 44 + 1);

    assert.equal(
      result.estimatedMovementTimeMs,
      Math.round(100 + 200 * expectedID),
    );
  });

  it('accepts targets meeting the 44px minimum', () => {
    const result = evaluateFittsTarget({
      widthPx: 44,
      heightPx: 44,
      distancePx: 100,
    });

    assert.equal(result.meetsWcagMinimum, true);
  });

  it('rejects targets smaller than 44px in either dimension', () => {
    const result = evaluateFittsTarget({
      widthPx: 44,
      heightPx: 30,
      distancePx: 100,
    });

    assert.equal(result.meetsWcagMinimum, false);
  });

  it('classifies ergonomics ratings correctly', () => {
    const cases = [
      { distancePx: 20, expected: 'optimal' },
      { distancePx: 300, expected: 'acceptable' },
      { distancePx: 1_000, expected: 'strenuous' },
      { distancePx: 3_000, expected: 'inaccessible' },
    ] as const;

    for (const testCase of cases) {
      const result = evaluateFittsTarget({
        widthPx: 100,
        heightPx: 100,
        distancePx: testCase.distancePx,
      });

      assert.equal(
        result.ergonomicsRating,
        testCase.expected,
        `Unexpected rating at distance ${testCase.distancePx}px`,
      );
    }
  });

  it('returns zero difficulty when distance is zero', () => {
    const result = evaluateFittsTarget({
      widthPx: 44,
      heightPx: 44,
      distancePx: 0,
    });

    assert.equal(result.indexOfDifficultyBits, 0);
    assert.equal(result.estimatedMovementTimeMs, 50);
  });

  it('throws RangeError for zero or negative target dimensions', () => {
    for (const dimensions of [
      { widthPx: 0, heightPx: 44, distancePx: 100 },
      { widthPx: 44, heightPx: 0, distancePx: 100 },
      { widthPx: -10, heightPx: 44, distancePx: 100 },
    ]) {
      assert.throws(
        () => evaluateFittsTarget(dimensions),
        RangeError,
      );
    }
  });

  it('throws RangeError for non-finite target dimensions', () => {
    for (const dimensions of [
      { widthPx: NaN, heightPx: 44, distancePx: 100 },
      { widthPx: 44, heightPx: Infinity, distancePx: 100 },
    ]) {
      assert.throws(
        () => evaluateFittsTarget(dimensions),
        RangeError,
      );
    }
  });

  it('throws RangeError for negative or non-finite distances', () => {
    for (const distancePx of [-10, NaN, Infinity, -Infinity]) {
      assert.throws(
        () => evaluateFittsTarget({
          widthPx: 44,
          heightPx: 44,
          distancePx,
        }),
        RangeError,
      );
    }
  });

  it('uses desktop coefficients for tablet stylus as a fallback', () => {
    const target = {
      widthPx: 44,
      heightPx: 44,
      distancePx: 200,
    };

    const desktop = evaluateFittsTarget(target, 'desktop_mouse');
    const tablet = evaluateFittsTarget(target, 'tablet_stylus');

    assert.equal(
      tablet.estimatedMovementTimeMs,
      desktop.estimatedMovementTimeMs,
    );
  });

  it('provides a recommendation when the target fails the 44px threshold', () => {
    const result = evaluateFittsTarget({
      widthPx: 20,
      heightPx: 20,
      distancePx: 400,
    });

    assert.equal(result.meetsWcagMinimum, false);
    assert.match(result.recommendation, /44/);
  });
});

describe('calculateMobileThumbZoneDifficulty', () => {
  it('classifies targets in the natural thumb zone', () => {
    const result = calculateMobileThumbZoneDifficulty(200, 1000);

    assert.equal(result.zone, 'natural');
    assert.equal(result.penaltyMultiplier, 1.0);
  });

  it('classifies targets in the stretch zone', () => {
    const result = calculateMobileThumbZoneDifficulty(500, 1000);

    assert.equal(result.zone, 'stretch');
    assert.equal(result.penaltyMultiplier, 1.3);
  });

  it('classifies targets in the hard-to-reach zone', () => {
    const result = calculateMobileThumbZoneDifficulty(800, 1000);

    assert.equal(result.zone, 'hard_to_reach');
    assert.equal(result.penaltyMultiplier, 1.6);
  });

  it('handles exact zone boundaries', () => {
    assert.equal(
      calculateMobileThumbZoneDifficulty(400, 1000).zone,
      'natural',
    );

    assert.equal(
      calculateMobileThumbZoneDifficulty(700, 1000).zone,
      'stretch',
    );
  });

  it('handles the bottom and top viewport boundaries', () => {
    assert.equal(
      calculateMobileThumbZoneDifficulty(0, 1000).zone,
      'natural',
    );

    assert.equal(
      calculateMobileThumbZoneDifficulty(1000, 1000).zone,
      'hard_to_reach',
    );
  });

  it('throws RangeError for invalid viewport dimensions', () => {
    for (const viewportHeightPx of [0, -100, NaN, Infinity]) {
      assert.throws(
        () => calculateMobileThumbZoneDifficulty(100, viewportHeightPx),
        RangeError,
      );
    }
  });

  it('throws RangeError for non-finite thumb offsets', () => {
    for (const targetOffsetYPx of [NaN, Infinity, -Infinity]) {
      assert.throws(
        () => calculateMobileThumbZoneDifficulty(targetOffsetYPx, 1000),
        RangeError,
      );
    }
  });

  it('throws RangeError for offsets outside the viewport', () => {
    assert.throws(
      () => calculateMobileThumbZoneDifficulty(-10, 1000),
      RangeError,
    );

    assert.throws(
      () => calculateMobileThumbZoneDifficulty(1100, 1000),
      RangeError,
    );
  });
});
