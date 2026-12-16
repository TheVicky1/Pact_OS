export interface StreakSummary {
    currentStreak: number;
    longestStreak: number;
    totalActive: number;
    totalDays: number;
    completionRate: number;
}

/**
 * Computes current streak, longest streak, active count, total days, and
 * completion rate from an oldest-to-newest array of daily completion booleans.
 */
export function computeStreakSummary(history: readonly boolean[]): StreakSummary {
    if (!Array.isArray(history)) {
        throw new TypeError('history must be an array of booleans');
    }

    let running = 0;
    let longestStreak = 0;
    let totalActive = 0;

    for (let i = 0; i < history.length; i += 1) {
        const entry = history[i];
        if (typeof entry !== 'boolean') {
            throw new TypeError(`history[${i}] must be a boolean`);
        }
        if (entry) {
            totalActive += 1;
            running += 1;
            if (running > longestStreak) {
                longestStreak = running;
            }
        } else {
            running = 0;
        }
    }

    const totalDays = history.length;
    const completionRate =
        totalDays === 0 ? 0 : Math.round((totalActive / totalDays) * 10_000) / 10_000;

    return {
        currentStreak: running,
        longestStreak,
        totalActive,
        totalDays,
        completionRate,
    };
}
