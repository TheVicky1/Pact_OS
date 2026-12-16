import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStreakSummary } from '../src/lib/analytics/streak-window';

describe('Habit Streak Window Analyzer (streak-window.ts)', () => {
    it('returns zeroes for an empty history', () => {
        assert.deepStrictEqual(computeStreakSummary([]), {
            currentStreak: 0,
            longestStreak: 0,
            totalActive: 0,
            totalDays: 0,
            completionRate: 0,
        });
    });

    it('computes currentStreak, longestStreak, totalActive, and rounded completionRate', () => {
        const history = [true, true, true, false, true, true];
        const snapshot = [...history];
        assert.deepStrictEqual(computeStreakSummary(history), {
            currentStreak: 2,
            longestStreak: 3,
            totalActive: 5,
            totalDays: 6,
            completionRate: 0.8333,
        });
        assert.deepStrictEqual(history, snapshot);
    });

    it('resets currentStreak to 0 when the most recent day is false', () => {
        assert.deepStrictEqual(computeStreakSummary([true, true, false]), {
            currentStreak: 0,
            longestStreak: 2,
            totalActive: 2,
            totalDays: 3,
            completionRate: 0.6667,
        });
    });

    it('handles all-true and all-false histories', () => {
        assert.deepStrictEqual(computeStreakSummary([true, true, true, true]), {
            currentStreak: 4,
            longestStreak: 4,
            totalActive: 4,
            totalDays: 4,
            completionRate: 1,
        });
        assert.deepStrictEqual(computeStreakSummary([false, false, false]), {
            currentStreak: 0,
            longestStreak: 0,
            totalActive: 0,
            totalDays: 3,
            completionRate: 0,
        });
    });

    it('throws TypeError when history is not an array or has non-boolean items', () => {
        assert.throws(() => computeStreakSummary('true' as unknown as boolean[]), TypeError);
        assert.throws(() => computeStreakSummary(null as unknown as boolean[]), TypeError);
        assert.throws(
            () => computeStreakSummary([true, 1 as unknown as boolean, false]),
            TypeError
        );
        assert.throws(
            () => computeStreakSummary([true, null as unknown as boolean]),
            TypeError
        );
    });
});
