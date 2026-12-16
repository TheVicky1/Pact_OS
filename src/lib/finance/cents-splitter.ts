function assertNonNegativeSafeInt(value: number, label: string): void {
    if (!Number.isSafeInteger(value) || value < 0) {
        throw new RangeError(`${label} must be a non-negative safe integer`);
    }
}

/**
 * Splits `totalCents` into `parts` integer buckets, distributing any remainder
 * (+1 cent each) deterministically from index 0 upward.
 */
export function splitCentsEqually(totalCents: number, parts: number): number[] {
    assertNonNegativeSafeInt(totalCents, 'totalCents');
    if (!Number.isSafeInteger(parts) || parts < 1) {
        throw new RangeError('parts must be a positive safe integer');
    }

    const base = Math.floor(totalCents / parts);
    const remainder = totalCents % parts;
    const result = new Array<number>(parts);

    for (let i = 0; i < parts; i += 1) {
        result[i] = i < remainder ? base + 1 : base;
    }

    return result;
}

/**
 * Splits `totalCents` proportionally by `weights` using largest-remainder
 * (Hamilton) integer allocation so the sum always equals `totalCents`.
 */
export function splitCentsByWeights(
    totalCents: number,
    weights: readonly number[]
): number[] {
    assertNonNegativeSafeInt(totalCents, 'totalCents');
    if (!Array.isArray(weights) || weights.length === 0) {
        throw new RangeError('weights must be a non-empty array');
    }

    let totalWeight = 0;
    for (let i = 0; i < weights.length; i += 1) {
        const w = weights[i];
        if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
            throw new RangeError(`weights[${i}] must be a finite non-negative number`);
        }
        totalWeight += w;
    }

    if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
        throw new RangeError('sum of weights must be greater than 0');
    }

    const allocations = new Array<number>(weights.length);
    const remainders: Array<{ index: number; remainder: number }> = [];
    let allocatedSum = 0;

    for (let i = 0; i < weights.length; i += 1) {
        const exact = (totalCents * weights[i]) / totalWeight;
        const floored = Math.floor(exact);
        allocations[i] = floored;
        allocatedSum += floored;
        remainders.push({ index: i, remainder: exact - floored });
    }

    const remainingCents = totalCents - allocatedSum;
    remainders.sort((a, b) => {
        if (b.remainder !== a.remainder) {
            return b.remainder - a.remainder;
        }
        return a.index - b.index;
    });

    for (let i = 0; i < remainingCents; i += 1) {
        allocations[remainders[i].index] += 1;
    }

    return allocations;
}
