import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    findFreeGaps,
    intervalsOverlap,
    mergeIntervals,
    type TimeInterval,
} from '../src/lib/time/interval-overlap';

describe('Interval Overlap & Free-Gap Detector (interval-overlap.ts)', () => {
    it('detects half-open overlap and treats touching intervals as non-overlapping', () => {
        assert.strictEqual(
            intervalsOverlap({ startMs: 100, endMs: 200 }, { startMs: 150, endMs: 250 }),
            true
        );
        assert.strictEqual(
            intervalsOverlap({ startMs: 100, endMs: 200 }, { startMs: 200, endMs: 300 }),
            false
        );
        assert.strictEqual(
            intervalsOverlap({ startMs: 200, endMs: 300 }, { startMs: 100, endMs: 200 }),
            false
        );
    });

    it('merges overlapping and touching intervals without mutating input', () => {
        const input: TimeInterval[] = [
            { startMs: 300, endMs: 400 },
            { startMs: 100, endMs: 200 },
            { startMs: 150, endMs: 250 },
            { startMs: 250, endMs: 300 },
            { startMs: 500, endMs: 600 },
        ];
        const snapshot = input.map((item) => ({ ...item }));

        assert.deepStrictEqual(mergeIntervals([]), []);
        assert.deepStrictEqual(mergeIntervals(input), [
            { startMs: 100, endMs: 400 },
            { startMs: 500, endMs: 600 },
        ]);
        assert.deepStrictEqual(input, snapshot);
    });

    it('finds free gaps inside windowRange and filters by minGapMs', () => {
        const windowRange: TimeInterval = { startMs: 1000, endMs: 2000 };
        const busy: TimeInterval[] = [
            { startMs: 900, endMs: 1100 },
            { startMs: 1200, endMs: 1400 },
            { startMs: 1400, endMs: 1500 },
            { startMs: 1850, endMs: 2100 },
        ];

        assert.deepStrictEqual(findFreeGaps(busy, windowRange), [
            { startMs: 1100, endMs: 1200 },
            { startMs: 1500, endMs: 1850 },
        ]);
        assert.deepStrictEqual(findFreeGaps(busy, windowRange, 200), [
            { startMs: 1500, endMs: 1850 },
        ]);
        assert.deepStrictEqual(findFreeGaps([], windowRange), [windowRange]);
    });

    it('throws TypeError for invalid intervals and RangeError for invalid bounds or minGapMs', () => {
        assert.throws(
            () =>
                intervalsOverlap(
                    { startMs: Number.NaN, endMs: 100 },
                    { startMs: 0, endMs: 100 }
                ),
            TypeError
        );
        assert.throws(
            () => intervalsOverlap({ startMs: 100, endMs: 100 }, { startMs: 0, endMs: 100 }),
            RangeError
        );
        assert.throws(
            () => mergeIntervals([{ startMs: 200, endMs: 100 }]),
            RangeError
        );
        assert.throws(
            () => findFreeGaps([], { startMs: 0, endMs: 100 }, -1),
            RangeError
        );
        assert.throws(
            () => findFreeGaps([], { startMs: 0, endMs: 100 }, Number.POSITIVE_INFINITY),
            RangeError
        );
    });
});
