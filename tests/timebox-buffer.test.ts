import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateTimeboxBuffer,
  type PlannedTaskItem,
} from '../src/lib/focus/timebox-buffer';

describe('Critical Chain Timebox Safety Buffer (timebox-buffer.ts)', () => {
  describe('single-task and default uncertainty behavior', () => {
    it('computes compression, default medium uncertainty, and totals for a single-task sprint', () => {
      const tasks: PlannedTaskItem[] = [
        { id: 'task-1', name: 'Draft RFC', estimatedMinutes: 100 },
      ];

      const plan = calculateTimeboxBuffer(tasks);

      assert.equal(plan.tasks.length, 1);
      assert.deepEqual(plan.tasks[0], {
        id: 'task-1',
        compressedMinutes: 70,
        bufferContributionMinutes: 25,
      });
      assert.equal(plan.totalWorkMinutes, 70);
      assert.equal(plan.totalBufferMinutes, 25);
      assert.equal(plan.totalSprintMinutes, 95);
      assert.ok(
        Math.abs(plan.bufferRatioPercent - (25 / 95) * 100) < 1e-12,
        `Expected bufferRatioPercent ~26.3158, got ${plan.bufferRatioPercent}`
      );
    });

    it('applies exact 30% compression (0.70 multiplier) without premature rounding', () => {
      const plan = calculateTimeboxBuffer([
        { id: 't-15', name: 'Quick sync', estimatedMinutes: 15, uncertainty: 'low' },
      ]);

      assert.equal(plan.tasks[0].compressedMinutes, 10.5);
      assert.equal(plan.totalWorkMinutes, 10.5);
    });
  });

  describe('uncertainty weights and root-sum-square buffer aggregation', () => {
    it('evaluates all four uncertainty tiers and preserves task IDs and ordering', () => {
      const tasks: PlannedTaskItem[] = [
        { id: 'alpha', name: 'Routine chore', estimatedMinutes: 20, uncertainty: 'low' },
        { id: 'beta', name: 'Feature subtask', estimatedMinutes: 16, uncertainty: 'medium' },
        { id: 'gamma', name: 'Cross-service fix', estimatedMinutes: 30, uncertainty: 'high' },
        { id: 'delta', name: 'R&D spike', estimatedMinutes: 140, uncertainty: 'exploratory' },
      ];

      const plan = calculateTimeboxBuffer(tasks);

      // Expected per-task values:
      // alpha: compressed 14, buffer contribution 20 * 0.15 = 3
      // beta:  compressed 11.2, buffer contribution 16 * 0.25 = 4
      // gamma: compressed 21, buffer contribution 30 * 0.40 = 12
      // delta: compressed 98, buffer contribution 140 * 0.60 = 84
      assert.deepEqual(
        plan.tasks.map((t) => t.id),
        ['alpha', 'beta', 'gamma', 'delta']
      );
      assert.equal(plan.tasks[0].compressedMinutes, 14);
      assert.equal(plan.tasks[0].bufferContributionMinutes, 3);

      assert.ok(Math.abs(plan.tasks[1].compressedMinutes - 11.2) < 1e-12);
      assert.equal(plan.tasks[1].bufferContributionMinutes, 4);

      assert.equal(plan.tasks[2].compressedMinutes, 21);
      assert.equal(plan.tasks[2].bufferContributionMinutes, 12);

      assert.equal(plan.tasks[3].compressedMinutes, 98);
      assert.equal(plan.tasks[3].bufferContributionMinutes, 84);

      // RSS = sqrt(3^2 + 4^2 + 12^2 + 84^2) = sqrt(7225) = 85
      assert.ok(Math.abs(plan.totalWorkMinutes - 144.2) < 1e-12);
      assert.equal(plan.totalBufferMinutes, 85);
      assert.ok(Math.abs(plan.totalSprintMinutes - 229.2) < 1e-12);
      assert.ok(
        Math.abs(plan.bufferRatioPercent - (85 / 229.2) * 100) < 1e-12
      );
    });

    it('computes centralized RSS buffer smaller than linear sum for multi-task sprint', () => {
      const plan = calculateTimeboxBuffer([
        { id: 't-low', name: 'Known refactor', estimatedMinutes: 200, uncertainty: 'low' },
        { id: 't-high', name: 'Uncertain migration', estimatedMinutes: 100, uncertainty: 'high' },
      ]);

      // Contributions: 30 and 40 -> RSS = sqrt(900 + 1600) = 50 (< 70 linear sum)
      assert.equal(plan.totalWorkMinutes, 210);
      assert.equal(plan.totalBufferMinutes, 50);
      assert.equal(plan.totalSprintMinutes, 260);
      assert.ok(Math.abs(plan.bufferRatioPercent - (50 / 260) * 100) < 1e-12);
    });

    it('rounds the centralized RSS buffer to the nearest integer minute', () => {
      // Two 40m medium tasks -> contributions 10, 10 -> sqrt(200) = 14.142... -> 14
      const roundedDown = calculateTimeboxBuffer([
        { id: 'a', name: 'Task A', estimatedMinutes: 40 },
        { id: 'b', name: 'Task B', estimatedMinutes: 40 },
      ]);
      assert.equal(roundedDown.totalBufferMinutes, 14);
      assert.equal(roundedDown.totalWorkMinutes, 56);
      assert.equal(roundedDown.totalSprintMinutes, 70);
      assert.equal(roundedDown.bufferRatioPercent, 20);

      // Two 44m medium tasks -> contributions 11, 11 -> sqrt(242) = 15.556... -> 16
      const roundedUp = calculateTimeboxBuffer([
        { id: 'c', name: 'Task C', estimatedMinutes: 44 },
        { id: 'd', name: 'Task D', estimatedMinutes: 44 },
      ]);
      assert.equal(roundedUp.totalBufferMinutes, 16);
      assert.ok(Math.abs(roundedUp.totalWorkMinutes - 61.6) < 1e-12);
      assert.ok(Math.abs(roundedUp.totalSprintMinutes - 77.6) < 1e-12);
    });

    it('handles fractional task durations accurately', () => {
      const plan = calculateTimeboxBuffer([
        { id: 'frac-1', name: 'Quick triage', estimatedMinutes: 12.5, uncertainty: 'high' },
        { id: 'frac-2', name: 'Code review', estimatedMinutes: 7.5, uncertainty: 'exploratory' },
      ]);

      // 12.5 * 0.70 = 8.75, 12.5 * 0.40 = 5
      // 7.5 * 0.70 = 5.25, 7.5 * 0.60 = 4.5
      // totalWorkMinutes = 14
      // RSS = sqrt(25 + 20.25) = sqrt(45.25) ~= 6.7268 -> rounds to 7
      assert.equal(plan.tasks[0].compressedMinutes, 8.75);
      assert.equal(plan.tasks[0].bufferContributionMinutes, 5);
      assert.equal(plan.tasks[1].compressedMinutes, 5.25);
      assert.equal(plan.tasks[1].bufferContributionMinutes, 4.5);
      assert.equal(plan.totalWorkMinutes, 14);
      assert.equal(plan.totalBufferMinutes, 7);
      assert.equal(plan.totalSprintMinutes, 21);
      assert.ok(Math.abs(plan.bufferRatioPercent - (7 / 21) * 100) < 1e-12);
    });
  });

  describe('immutability and input validation', () => {
    it('does not mutate input array or task items and is deterministic', () => {
      const taskA: PlannedTaskItem = Object.freeze({
        id: 'imm-1',
        name: 'Immutable task 1',
        estimatedMinutes: 60,
        uncertainty: 'low',
      });
      const taskB: PlannedTaskItem = Object.freeze({
        id: 'imm-2',
        name: 'Immutable task 2',
        estimatedMinutes: 80,
      });
      const input = Object.freeze([taskA, taskB]);

      const firstRun = calculateTimeboxBuffer(input);
      const secondRun = calculateTimeboxBuffer(input);

      assert.deepEqual(firstRun, secondRun);
      assert.deepEqual(input, [
        { id: 'imm-1', name: 'Immutable task 1', estimatedMinutes: 60, uncertainty: 'low' },
        { id: 'imm-2', name: 'Immutable task 2', estimatedMinutes: 80 },
      ]);
    });

    it('throws RangeError for an empty task array', () => {
      assert.throws(() => calculateTimeboxBuffer([]), RangeError);
    });

    it('throws RangeError for zero task duration', () => {
      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'zero', name: 'Zero duration', estimatedMinutes: 0 },
          ]),
        RangeError
      );
    });

    it('throws RangeError for negative task durations', () => {
      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'valid', name: 'Valid task', estimatedMinutes: 30 },
            { id: 'neg', name: 'Negative duration', estimatedMinutes: -15 },
          ]),
        RangeError
      );

      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'neg-frac', name: 'Negative fraction', estimatedMinutes: -0.5 },
          ]),
        RangeError
      );
    });

    it('throws RangeError for non-finite task estimates (NaN, Infinity, -Infinity)', () => {
      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'nan', name: 'NaN task', estimatedMinutes: Number.NaN },
          ]),
        RangeError
      );

      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'inf', name: 'Infinite task', estimatedMinutes: Number.POSITIVE_INFINITY },
          ]),
        RangeError
      );

      assert.throws(
        () =>
          calculateTimeboxBuffer([
            { id: 'ninf', name: 'Negative infinite task', estimatedMinutes: Number.NEGATIVE_INFINITY },
          ]),
        RangeError
      );
    });
  });
});
