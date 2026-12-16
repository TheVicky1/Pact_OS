export interface TimeInterval {
    /** Start timestamp in finite milliseconds (inclusive). */
    startMs: number;
    /** End timestamp in finite milliseconds (exclusive, strictly > startMs). */
    endMs: number;
}

function validateInterval(interval: TimeInterval, label: string): void {
    if (
        typeof interval !== 'object' ||
        interval === null ||
        typeof interval.startMs !== 'number' ||
        typeof interval.endMs !== 'number' ||
        !Number.isFinite(interval.startMs) ||
        !Number.isFinite(interval.endMs)
    ) {
        throw new TypeError(`${label} must have finite startMs and endMs numbers`);
    }
    if (interval.endMs <= interval.startMs) {
        throw new RangeError(`${label}.endMs must be strictly greater than startMs`);
    }
}

/**
 * Returns `true` when half-open intervals `[a.startMs, a.endMs)` and
 * `[b.startMs, b.endMs)` share a non-empty intersection.
 */
export function intervalsOverlap(a: TimeInterval, b: TimeInterval): boolean {
    validateInterval(a, 'a');
    validateInterval(b, 'b');
    return a.startMs < b.endMs && b.startMs < a.endMs;
}

/**
 * Merges overlapping or adjacent touching `[startMs, endMs)` intervals into a
 * new sorted, disjoint array without mutating the input.
 */
export function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
    if (!Array.isArray(intervals)) {
        throw new TypeError('intervals must be an array');
    }
    if (intervals.length === 0) {
        return [];
    }

    const sorted: TimeInterval[] = intervals.map((item, index) => {
        validateInterval(item, `intervals[${index}]`);
        return { startMs: item.startMs, endMs: item.endMs };
    });

    sorted.sort((x, y) => (x.startMs !== y.startMs ? x.startMs - y.startMs : x.endMs - y.endMs));

    const merged: TimeInterval[] = [{ ...sorted[0] }];
    for (let i = 1; i < sorted.length; i += 1) {
        const current = sorted[i];
        const last = merged[merged.length - 1];
        if (current.startMs <= last.endMs) {
            if (current.endMs > last.endMs) {
                last.endMs = current.endMs;
            }
        } else {
            merged.push({ ...current });
        }
    }

    return merged;
}

/**
 * Returns sorted `[startMs, endMs)` free-time gaps inside `windowRange` not
 * covered by `busy`, filtered by `endMs - startMs >= minGapMs` (default `1`).
 */
export function findFreeGaps(
    busy: readonly TimeInterval[],
    windowRange: TimeInterval,
    minGapMs = 1
): TimeInterval[] {
    validateInterval(windowRange, 'windowRange');
    if (typeof minGapMs !== 'number' || !Number.isFinite(minGapMs) || minGapMs < 0) {
        throw new RangeError('minGapMs must be a finite non-negative number');
    }

    const mergedBusy = mergeIntervals(busy);
    const gaps: TimeInterval[] = [];
    let cursor = windowRange.startMs;

    for (const block of mergedBusy) {
        if (block.endMs <= cursor) {
            continue;
        }
        if (block.startMs >= windowRange.endMs) {
            break;
        }
        if (block.startMs > cursor) {
            const gapEnd = Math.min(block.startMs, windowRange.endMs);
            if (gapEnd - cursor >= minGapMs) {
                gaps.push({ startMs: cursor, endMs: gapEnd });
            }
        }
        cursor = Math.max(cursor, Math.min(block.endMs, windowRange.endMs));
        if (cursor >= windowRange.endMs) {
            break;
        }
    }

    if (cursor < windowRange.endMs && windowRange.endMs - cursor >= minGapMs) {
        gaps.push({ startMs: cursor, endMs: windowRange.endMs });
    }

    return gaps;
}
