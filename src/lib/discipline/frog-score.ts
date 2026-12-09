/**
 * Eat-The-Frog Task Frog Score & Morning Priority Ranker
 *
 * Implements the "Eat That Frog!" principle: the highest-friction, highest
 * leverage task should be attacked first, while willpower is still intact.
 *
 * Score model:
 *
 *   frogScore = cognitiveResistance * 4.5
 *             + impactScore * 4.5
 *             + (isDueTodayOrOverdue ? 10 : 0)
 *
 * Both inputs are clamped to the documented 1-10 scale, so the score is
 * bounded to [0, 100]; it is rounded to one decimal place for stable display.
 *
 * Dependency-free: plain TypeScript and the JavaScript Math API only.
 *
 * @module src/lib/discipline/frog-score
 */

export interface CandidateTask {
  /** Stable task identifier. */
  id: string;
  /** Human readable task title. */
  title: string;
  /** Perceived friction, 1 (effortless) to 10 (intimidating). */
  cognitiveResistance: number;
  /** Strategic leverage, 1 (trivial errand) to 10 (transformative milestone). */
  impactScore: number;
  /** Whether the task is due today or already overdue. */
  isDueTodayOrOverdue: boolean;
  /** Optional effort estimate in minutes; shorter wins ties. */
  estimatedMinutes?: number;
}

export interface RankedFrogTask extends CandidateTask {
  /** Composite Frog Score in [0, 100], rounded to 1 decimal place. */
  frogScore: number;
  /** True strictly for the single top-ranked task. */
  isPrimaryFrog: boolean;
  /** 1-based rank (1 = the day's Frog). */
  rank: number;
}

export interface FrogRankingResult {
  /** The single task to do first, or null when there is nothing to rank. */
  primaryFrog: RankedFrogTask | null;
  /** All candidate tasks, ranked from highest to lowest Frog Score. */
  rankedTasks: RankedFrogTask[];
  /** Number of candidate tasks that were ranked. */
  totalCandidateCount: number;
}

const MIN_SCALE_VALUE = 1;
const MAX_SCALE_VALUE = 10;
const WEIGHT_PER_POINT = 4.5;
const DUE_TODAY_BONUS = 10;
const MAX_FROG_SCORE = 100;

/**
 * Rounds to 1 decimal place, matching the public precision contract.
 *
 * Binary floating point leaves noise such as 12.149999999999999 next to
 * 12.150000000000002 for the same arithmetic total. Rounding to six decimals
 * first removes that noise, so two tasks with the same total get the same
 * number and the ranker can compare the scores for equality.
 */
function roundTo1Decimal(value: number): number {
  const denoised = Number(value.toFixed(6));
  return Math.round(denoised * 10) / 10;
}

/**
 * Clamps a 1-10 slider value. Non-finite input falls back to the floor of the
 * scale instead of poisoning the score with NaN.
 */
function clampScaleValue(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return MIN_SCALE_VALUE;
  }
  return Math.min(MAX_SCALE_VALUE, Math.max(MIN_SCALE_VALUE, value));
}

/**
 * Computes the composite Frog Score for a single candidate task.
 *
 * The result is always within [0, 100] and rounded to one decimal place, so it
 * can be shown directly in the UI without further formatting.
 *
 * @param task Candidate task with friction, impact and due-today attributes
 * @returns Frog Score in [0, 100], rounded to 1 decimal place
 * @throws {TypeError} If the task is not an object
 */
export function calculateFrogScore(task: CandidateTask): number {
  if (task === null || typeof task !== 'object') {
    throw new TypeError('task must be provided as an object');
  }

  const resistance = clampScaleValue(task.cognitiveResistance);
  const impact = clampScaleValue(task.impactScore);
  const dueBonus = task.isDueTodayOrOverdue === true ? DUE_TODAY_BONUS : 0;

  const rawScore = resistance * WEIGHT_PER_POINT + impact * WEIGHT_PER_POINT + dueBonus;

  return roundTo1Decimal(Math.min(MAX_FROG_SCORE, Math.max(0, rawScore)));
}

/**
 * Tie-break weight for the optional estimate. Tasks without an estimate are
 * ranked after tasks that advertise a short one, never before them.
 */
function estimateOrInfinity(task: CandidateTask): number {
  const minutes = task.estimatedMinutes;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
    return Number.POSITIVE_INFINITY;
  }
  return minutes;
}

/**
 * Ranks a backlog and marks the single task to do first.
 *
 * Order is descending by Frog Score; ties break on higher impact, then on the
 * shorter estimate, then on the original input order so the ranking is stable
 * across calls.
 *
 * @param tasks Candidate tasks in any order
 * @returns Primary frog, fully ranked task list and candidate count
 * @throws {TypeError} If tasks is not an array
 */
export function rankMorningFrogTasks(tasks: CandidateTask[]): FrogRankingResult {
  if (!Array.isArray(tasks)) {
    throw new TypeError('tasks must be an array');
  }

  if (tasks.length === 0) {
    return { primaryFrog: null, rankedTasks: [], totalCandidateCount: 0 };
  }

  const scored = tasks.map((task, index) => ({
    task,
    index,
    frogScore: calculateFrogScore(task),
    impact: clampScaleValue(task?.impactScore),
    estimate: estimateOrInfinity(task),
  }));

  scored.sort((a, b) => {
    if (b.frogScore !== a.frogScore) return b.frogScore - a.frogScore;
    if (b.impact !== a.impact) return b.impact - a.impact;
    if (a.estimate !== b.estimate) {
      if (a.estimate === Number.POSITIVE_INFINITY) return 1;
      if (b.estimate === Number.POSITIVE_INFINITY) return -1;
      return a.estimate - b.estimate;
    }
    return a.index - b.index;
  });

  const rankedTasks: RankedFrogTask[] = scored.map((entry, position) => ({
    ...entry.task,
    frogScore: entry.frogScore,
    isPrimaryFrog: position === 0,
    rank: position + 1,
  }));

  return {
    primaryFrog: rankedTasks[0],
    rankedTasks,
    totalCandidateCount: tasks.length,
  };
}
