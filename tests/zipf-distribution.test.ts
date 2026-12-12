import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateZipfPriorityDistribution,
  TaskFocusAllocation,
} from '../src/lib/analytics/zipf-distribution';

const task = (taskId: string, focusMinutes: number): TaskFocusAllocation => ({
  taskId,
  taskTitle: taskId,
  focusMinutes,
});

const assertClose = (actual: number, expected: number, epsilon = 1e-3): void => {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`,
  );
};

describe('evaluateZipfPriorityDistribution', () => {
  it('returns an empty neutral evaluation for no tasks', () => {
    const report = evaluateZipfPriorityDistribution([]);

    assert.equal(report.isPowerLawDistributed, false);
    assert.deepEqual(report.idealShares, []);
    assert.deepEqual(report.actualShares, []);
    assert.equal(report.rootMeanSquareError, 0);
    assert.equal(report.topPriorityFocusRatio, 0);
    assert.equal(report.diagnosis, 'diffuse_attention_warning');
    assert.match(report.actionableInsight, /No tasks tracked yet/);
  });

  it('scores a perfect Zipf allocation as strong_focus with zero RMSE', () => {
    // 6 / 3 / 2 is exactly 1/1 : 1/2 : 1/3 normalised, i.e. s = 1.
    const report = evaluateZipfPriorityDistribution([
      task('ship-release', 6),
      task('review-prs', 3),
      task('inbox', 2),
    ]);

    assert.equal(report.isPowerLawDistributed, true);
    assert.equal(report.diagnosis, 'strong_focus');
    assertClose(report.rootMeanSquareError, 0, 1e-6);
    assertClose(report.topPriorityFocusRatio, 0.5455);
    assert.deepEqual(report.idealShares, [0.5455, 0.2727, 0.1818]);
    assert.deepEqual(report.actualShares, [0.5455, 0.2727, 0.1818]);
    assert.match(report.actionableInsight, /power law/);
  });

  it('sorts tasks descending before scoring, regardless of input order', () => {
    const unsorted = evaluateZipfPriorityDistribution([
      task('inbox', 2),
      task('ship-release', 6),
      task('review-prs', 3),
    ]);
    const sorted = evaluateZipfPriorityDistribution([
      task('ship-release', 6),
      task('review-prs', 3),
      task('inbox', 2),
    ]);

    assert.deepEqual(unsorted.actualShares, sorted.actualShares);
    assert.equal(unsorted.diagnosis, sorted.diagnosis);
    assert.equal(unsorted.rootMeanSquareError, sorted.rootMeanSquareError);
  });

  it('flags a completely flat allocation as moderate_hierarchy, not strong_focus', () => {
    // Three equal blocks: 1/3 each against an ideal 0.5455 / 0.2727 / 0.1818.
    const report = evaluateZipfPriorityDistribution([
      task('a', 60),
      task('b', 60),
      task('c', 60),
    ]);

    assert.equal(report.isPowerLawDistributed, false);
    assert.equal(report.diagnosis, 'moderate_hierarchy');
    assertClose(report.rootMeanSquareError, 0.1545);
    assert.ok(report.rootMeanSquareError > 0.08);
    assert.ok(report.rootMeanSquareError <= 0.18);
    assertClose(report.topPriorityFocusRatio, 0.3333);
  });

  it('handles a single task without dividing by zero', () => {
    const report = evaluateZipfPriorityDistribution([task('only', 120)]);

    assert.deepEqual(report.idealShares, [1]);
    assert.deepEqual(report.actualShares, [1]);
    assert.equal(report.rootMeanSquareError, 0);
    assert.equal(report.topPriorityFocusRatio, 1);
    assert.equal(report.diagnosis, 'strong_focus');
  });

  it('handles tasks that all have zero minutes without NaN', () => {
    const report = evaluateZipfPriorityDistribution([
      task('a', 0),
      task('b', 0),
      task('c', 0),
    ]);

    assert.deepEqual(report.actualShares, [0, 0, 0]);
    assert.equal(report.topPriorityFocusRatio, 0);
    assert.equal(Number.isNaN(report.rootMeanSquareError), false);
    assert.ok(report.idealShares.every((share: number) => Number.isFinite(share)));
    assert.match(report.actionableInsight, /No focus time logged/);
  });

  it('respects a steeper power-law exponent', () => {
    // s = 2 over two tasks gives ideal 1 : 0.25 -> 0.8 / 0.2, matched by 4 / 1.
    const report = evaluateZipfPriorityDistribution([task('a', 4), task('b', 1)], 2);

    assert.deepEqual(report.idealShares, [0.8, 0.2]);
    assert.deepEqual(report.actualShares, [0.8, 0.2]);
    assertClose(report.rootMeanSquareError, 0, 1e-6);
    assert.equal(report.diagnosis, 'strong_focus');
  });

  it('rejects a negative power-law exponent with RangeError', () => {
    assert.throws(() => evaluateZipfPriorityDistribution([task('a', 10)], -1), RangeError);
    assert.throws(() => evaluateZipfPriorityDistribution([task('a', 10)], 0), RangeError);
    assert.throws(() => evaluateZipfPriorityDistribution([task('a', 10)], Number.NaN), RangeError);
  });

  it('rejects negative focus minutes with a descriptive RangeError', () => {
    assert.throws(
      () => evaluateZipfPriorityDistribution([task('a', 60), task('b', -30)]),
      (error: unknown) =>
        error instanceof RangeError && /cannot be negative/.test(error.message) && error.message.includes('b'),
    );
  });

  it('rejects non-finite focus minutes with RangeError', () => {
    assert.throws(() => evaluateZipfPriorityDistribution([task('a', Number.NaN)]), RangeError);
    assert.throws(
      () => evaluateZipfPriorityDistribution([task('a', Number.POSITIVE_INFINITY)]),
      RangeError,
    );
  });

  it('rounds reported shares to four decimals and stays deterministic', () => {
    const input = [task('a', 6), task('b', 3), task('c', 2)];
    const first = evaluateZipfPriorityDistribution(input);
    const second = evaluateZipfPriorityDistribution(input);

    assert.deepEqual(first, second);
    for (const share of [...first.idealShares, ...first.actualShares]) {
      assert.equal(Math.round(share * 10000) / 10000, share);
    }
  });
});
