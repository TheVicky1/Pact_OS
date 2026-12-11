import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateConfusionMatrix,
  type ConfusionMatrixCounts,
} from '../src/lib/analytics/confusion-matrix';

describe('evaluateConfusionMatrix (confusion-matrix.ts)', () => {
  describe('core metrics and 4-decimal rounding', () => {
    it('computes accuracy, precision, recall, specificity, and F1/F-beta on standard counts', () => {
      const counts: ConfusionMatrixCounts = { tp: 45, fp: 5, fn: 10, tn: 40 };
      const metrics = evaluateConfusionMatrix(counts);

      assert.deepStrictEqual(metrics, {
        total: 100,
        accuracy: 0.85,
        precision: 0.9,
        recall: 0.8182,
        specificity: 0.8889,
        f1Score: 0.8571,
        fBetaScore: 0.8571,
        beta: 1,
      });
    });

    it('returns 1 across all metrics for a perfect classifier with positives and negatives', () => {
      const metrics = evaluateConfusionMatrix({ tp: 20, fp: 0, fn: 0, tn: 30 });

      assert.deepStrictEqual(metrics, {
        total: 50,
        accuracy: 1,
        precision: 1,
        recall: 1,
        specificity: 1,
        f1Score: 1,
        fBetaScore: 1,
        beta: 1,
      });
    });

    it('returns 0 across all metrics when every prediction is wrong', () => {
      const metrics = evaluateConfusionMatrix({ tp: 0, fp: 12, fn: 8, tn: 0 });

      assert.deepStrictEqual(metrics, {
        total: 20,
        accuracy: 0,
        precision: 0,
        recall: 0,
        specificity: 0,
        f1Score: 0,
        fBetaScore: 0,
        beta: 1,
      });
    });

    it('rounds metrics to 4 decimal places without intermediate F-score rounding drift', () => {
      // precision = 2/6 (0.3333), recall = 2/9 (0.2222)
      // exact F1 = 4/15 = 0.26666... -> 0.2667 (rounded precision/recall would yield 0.2666)
      const driftCheck = evaluateConfusionMatrix({ tp: 2, fp: 4, fn: 7, tn: 0 });
      assert.strictEqual(driftCheck.precision, 0.3333);
      assert.strictEqual(driftCheck.recall, 0.2222);
      assert.strictEqual(driftCheck.f1Score, 0.2667);

      // Binary float edge case: 2223 / 20000 = 0.11115 -> 0.1112
      const halfUpCheck = evaluateConfusionMatrix({ tp: 2223, fp: 17777, fn: 0, tn: 0 });
      assert.strictEqual(halfUpCheck.precision, 0.1112);

      // True tie near scaled = 14.5: 29 / 20000 = 0.00145 -> 0.0015
      const smallTieCheck = evaluateConfusionMatrix({ tp: 29, fp: 19971, fn: 0, tn: 0 });
      assert.strictEqual(smallTieCheck.precision, 0.0015);

      // Regression: strictly below midpoint (scaled = 14.499999999999996 < 14.5) must round to 0.0014
      const belowMidpointCheck = evaluateConfusionMatrix({
        tp: 203000000003,
        fp: 139797000002066,
        fn: 0,
        tn: 0,
      });
      assert.strictEqual(belowMidpointCheck.precision, 0.0014);
      assert.strictEqual(belowMidpointCheck.accuracy, 0.0014);

      // Tiny ratio underflow to 0 (scientific notation guard)
      const tinyCheck = evaluateConfusionMatrix({ tp: 1, fp: 200000, fn: 0, tn: 0 });
      assert.strictEqual(tinyCheck.precision, 0);
      assert.strictEqual(Number.isNaN(tinyCheck.precision), false);
    });
  });

  describe('zero-division guards', () => {
    it('returns 0 cleanly for all metrics when all four counts are 0', () => {
      const metrics = evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 0, tn: 0 });

      assert.deepStrictEqual(metrics, {
        total: 0,
        accuracy: 0,
        precision: 0,
        recall: 0,
        specificity: 0,
        f1Score: 0,
        fBetaScore: 0,
        beta: 1,
      });
    });

    it('returns 0 for precision and F-scores when tp + fp === 0', () => {
      const metrics = evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 10, tn: 10 });

      assert.strictEqual(metrics.accuracy, 0.5);
      assert.strictEqual(metrics.precision, 0);
      assert.strictEqual(metrics.recall, 0);
      assert.strictEqual(metrics.specificity, 1);
      assert.strictEqual(metrics.f1Score, 0);
      assert.strictEqual(metrics.fBetaScore, 0);
    });

    it('returns 0 for recall and F-scores when tp + fn === 0', () => {
      const metrics = evaluateConfusionMatrix({ tp: 0, fp: 4, fn: 0, tn: 16 });

      assert.strictEqual(metrics.accuracy, 0.8);
      assert.strictEqual(metrics.precision, 0);
      assert.strictEqual(metrics.recall, 0);
      assert.strictEqual(metrics.specificity, 0.8);
      assert.strictEqual(metrics.f1Score, 0);
      assert.strictEqual(metrics.fBetaScore, 0);
    });

    it('returns 0 for specificity when tn + fp === 0', () => {
      const metrics = evaluateConfusionMatrix({ tp: 7, fp: 0, fn: 3, tn: 0 });

      assert.strictEqual(metrics.accuracy, 0.7);
      assert.strictEqual(metrics.precision, 1);
      assert.strictEqual(metrics.recall, 0.7);
      assert.strictEqual(metrics.specificity, 0);
      assert.strictEqual(metrics.f1Score, 0.8235);
    });

    it('returns 0 for F-scores when tp === 0 with non-zero fp and fn', () => {
      const metrics = evaluateConfusionMatrix({ tp: 0, fp: 5, fn: 5, tn: 10 });

      assert.strictEqual(metrics.precision, 0);
      assert.strictEqual(metrics.recall, 0);
      assert.strictEqual(metrics.specificity, 0.6667);
      assert.strictEqual(metrics.f1Score, 0);
      assert.strictEqual(metrics.fBetaScore, 0);
    });
  });

  describe('F-beta score weighting', () => {
    const counts: ConfusionMatrixCounts = { tp: 20, fp: 10, fn: 30, tn: 40 };

    it('weights precision higher when beta = 0.5 while keeping f1Score at beta = 1', () => {
      const metrics = evaluateConfusionMatrix(counts, 0.5);

      assert.strictEqual(metrics.precision, 0.6667);
      assert.strictEqual(metrics.recall, 0.4);
      assert.strictEqual(metrics.f1Score, 0.5);
      assert.strictEqual(metrics.fBetaScore, 0.5882);
      assert.strictEqual(metrics.beta, 0.5);
    });

    it('weights recall higher when beta = 2 while keeping f1Score at beta = 1', () => {
      const metrics = evaluateConfusionMatrix(counts, 2);

      assert.strictEqual(metrics.f1Score, 0.5);
      assert.strictEqual(metrics.fBetaScore, 0.4348);
      assert.strictEqual(metrics.beta, 2);
    });

    it('handles extremely large beta values without overflowing to NaN', () => {
      const overflowSquared = evaluateConfusionMatrix(counts, 1e200);
      assert.strictEqual(overflowSquared.fBetaScore, overflowSquared.recall);

      const overflowDenominator = evaluateConfusionMatrix(counts, 1e155);
      assert.strictEqual(overflowDenominator.fBetaScore, overflowDenominator.recall);
    });
  });

  describe('validation of non-negative safe integers and beta', () => {
    it('accepts boundary safe integer values including 0, -0, and Number.MAX_SAFE_INTEGER', () => {
      const maxCheck = evaluateConfusionMatrix({
        tp: Number.MAX_SAFE_INTEGER,
        fp: -0,
        fn: 0,
        tn: 0,
      });

      assert.strictEqual(maxCheck.total, Number.MAX_SAFE_INTEGER);
      assert.strictEqual(maxCheck.accuracy, 1);
      assert.strictEqual(maxCheck.precision, 1);
      assert.strictEqual(maxCheck.recall, 1);
      assert.strictEqual(maxCheck.specificity, 0);
      assert.strictEqual(maxCheck.f1Score, 1);
      assert.strictEqual(Object.is(maxCheck.specificity, -0), false);
    });

    it('rejects negative integers on any of the four counts with RangeError', () => {
      assert.throws(() => evaluateConfusionMatrix({ tp: -1, fp: 0, fn: 0, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: -1, fn: 0, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: -1, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 0, tn: -1 }), RangeError);
    });

    it('rejects floating-point decimals on any of the four counts with RangeError', () => {
      assert.throws(() => evaluateConfusionMatrix({ tp: 1.5, fp: 0, fn: 0, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: 0.25, fn: 0, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 2.1, tn: 0 }), RangeError);
      assert.throws(() => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 0, tn: 3.9 }), RangeError);
    });

    it('rejects NaN, Infinity, and unsafe integers with RangeError', () => {
      assert.throws(
        () => evaluateConfusionMatrix({ tp: Number.NaN, fp: 0, fn: 0, tn: 0 }),
        RangeError,
      );
      assert.throws(
        () => evaluateConfusionMatrix({ tp: 0, fp: Number.POSITIVE_INFINITY, fn: 0, tn: 0 }),
        RangeError,
      );
      assert.throws(
        () => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: Number.NEGATIVE_INFINITY, tn: 0 }),
        RangeError,
      );
      assert.throws(
        () => evaluateConfusionMatrix({ tp: 0, fp: 0, fn: 0, tn: Number.MAX_SAFE_INTEGER + 1 }),
        RangeError,
      );
    });

    it('rejects non-number count fields and non-object inputs with TypeError', () => {
      // @ts-expect-error Testing invalid runtime input
      assert.throws(() => evaluateConfusionMatrix(null), TypeError);
      // @ts-expect-error Testing invalid runtime input
      assert.throws(() => evaluateConfusionMatrix(undefined), TypeError);
      // @ts-expect-error Testing invalid runtime input
      assert.throws(() => evaluateConfusionMatrix([1, 2, 3, 4]), TypeError);
      assert.throws(
        // @ts-expect-error Testing missing field
        () => evaluateConfusionMatrix({ tp: 1, fp: 1, fn: 1 }),
        TypeError,
      );
      assert.throws(
        // @ts-expect-error Testing non-number field
        () => evaluateConfusionMatrix({ tp: '1', fp: 0, fn: 0, tn: 0 }),
        TypeError,
      );
    });

    it('rejects invalid beta values', () => {
      const valid: ConfusionMatrixCounts = { tp: 5, fp: 2, fn: 1, tn: 10 };

      assert.throws(() => evaluateConfusionMatrix(valid, 0), RangeError);
      assert.throws(() => evaluateConfusionMatrix(valid, -1), RangeError);
      assert.throws(() => evaluateConfusionMatrix(valid, Number.NaN), RangeError);
      assert.throws(() => evaluateConfusionMatrix(valid, Number.POSITIVE_INFINITY), RangeError);
      // @ts-expect-error Testing non-number beta
      assert.throws(() => evaluateConfusionMatrix(valid, '2'), TypeError);
    });

    it('does not mutate the input object', () => {
      const input: ConfusionMatrixCounts = { tp: 12, fp: 3, fn: 5, tn: 20 };
      const snapshot = { ...input };

      const first = evaluateConfusionMatrix(input, 1.5);
      const second = evaluateConfusionMatrix(input, 1.5);

      assert.deepStrictEqual(input, snapshot);
      assert.deepStrictEqual(first, second);
    });
  });
});
