import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { splitCentsByWeights, splitCentsEqually } from '../src/lib/finance/cents-splitter';

describe('Integer-Cents Splitter (cents-splitter.ts)', () => {
    it('splits cents equally and distributes remainder from index 0 upward', () => {
        assert.deepStrictEqual(splitCentsEqually(100, 3), [34, 33, 33]);
        assert.deepStrictEqual(splitCentsEqually(101, 4), [26, 25, 25, 25]);
        assert.deepStrictEqual(splitCentsEqually(0, 3), [0, 0, 0]);
        assert.deepStrictEqual(splitCentsEqually(500, 1), [500]);
    });

    it('splits cents by weights using Hamilton largest-remainder with exact conservation', () => {
        assert.deepStrictEqual(splitCentsByWeights(100, [1, 1, 1]), [34, 33, 33]);
        assert.deepStrictEqual(splitCentsByWeights(10, [1, 2, 3]), [2, 3, 5]);
        assert.deepStrictEqual(splitCentsByWeights(100, [0, 1, 3]), [0, 25, 75]);

        const weights = [0.15, 0.35, 0.5];
        const snapshot = [...weights];
        const split = splitCentsByWeights(1003, weights);
        assert.strictEqual(
            split.reduce((acc, n) => acc + n, 0),
            1003
        );
        assert.deepStrictEqual(weights, snapshot);
    });

    it('throws RangeError for invalid totalCents, parts, or weights', () => {
        assert.throws(() => splitCentsEqually(-1, 2), RangeError);
        assert.throws(() => splitCentsEqually(10.5, 2), RangeError);
        assert.throws(() => splitCentsEqually(Number.MAX_SAFE_INTEGER + 1, 2), RangeError);
        assert.throws(() => splitCentsEqually(100, 0), RangeError);
        assert.throws(() => splitCentsEqually(100, -2), RangeError);
        assert.throws(() => splitCentsEqually(100, 1.5), RangeError);

        assert.throws(() => splitCentsByWeights(-5, [1, 1]), RangeError);
        assert.throws(() => splitCentsByWeights(100, []), RangeError);
        assert.throws(() => splitCentsByWeights(100, [0, 0]), RangeError);
        assert.throws(() => splitCentsByWeights(100, [1, -1]), RangeError);
        assert.throws(() => splitCentsByWeights(100, [1, Number.NaN]), RangeError);
        assert.throws(() => splitCentsByWeights(100, [1, Number.POSITIVE_INFINITY]), RangeError);
    });
});
