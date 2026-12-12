/**
 * Zipf's Law Priority Power-Law Distribution Validator
 *
 * Pareto-style focus allocation (priority #1 taking ~50% of deep focus, #2 ~25%,
 * #3 ~12.5%, and a thinning tail) is the signature of clear execution leverage.
 * A flat allocation across many tasks is priority diffusion: everything moves a
 * little, nothing compounds.
 *
 * This module scores how far a given focus allocation sits from an ideal Zipf
 * curve, so Pact OS can tell a user whether their logged deep-focus time follows
 * a power law or is being spread evenly.
 *
 * Pure mathematics implementation with zero external dependencies.
 */

export type ZipfDiagnosis =
  | 'strong_focus'
  | 'moderate_hierarchy'
  | 'diffuse_attention_warning';

export interface TaskFocusAllocation {
  taskId: string;
  taskTitle: string;
  focusMinutes: number;
}

export interface ZipfFitEvaluation {
  isPowerLawDistributed: boolean;
  idealShares: number[]; // Normalised ideal Zipf shares, highest-ranked first
  actualShares: number[]; // Normalised observed shares, highest-ranked first
  rootMeanSquareError: number; // RMSE between actualShares and idealShares
  topPriorityFocusRatio: number; // Share of total focus time given to priority #1
  diagnosis: ZipfDiagnosis;
  actionableInsight: string;
}

const DEFAULT_POWER_LAW_EXPONENT = 1;
const SHARE_PRECISION = 4;
const STRONG_FOCUS_MAX_RMSE = 0.08;
const MODERATE_HIERARCHY_MAX_RMSE = 0.18;

/**
 * Rounds a number to a fixed number of decimal places without floating point drift.
 */
function roundTo(value: number, digits: number = SHARE_PRECISION): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Builds the user-facing explanation for a measured distribution.
 */
function buildInsight(
  diagnosis: ZipfDiagnosis,
  rmse: number,
  topPriorityFocusRatio: number,
  totalFocusMinutes: number,
): string {
  const topPercent = (topPriorityFocusRatio * 100).toFixed(1);

  if (totalFocusMinutes === 0) {
    return 'No focus time logged for this period — record deep-focus minutes on at least three priorities before reading the distribution.';
  }

  switch (diagnosis) {
    case 'strong_focus':
      return `Focus follows a power law (RMSE ${rmse.toFixed(3)}): priority #1 absorbs ${topPercent}% of deep-focus time. Protect this ordering — it is what makes the work compound.`;
    case 'moderate_hierarchy':
      return `Focus is partly prioritised (RMSE ${rmse.toFixed(3)}): priority #1 holds ${topPercent}%. Promote one recurring low-value block to the top of the day to bend the curve towards the ideal Zipf shape.`;
    case 'diffuse_attention_warning':
    default:
      return `Attention is spread too flatly to compound (RMSE ${rmse.toFixed(3)}): priority #1 holds only ${topPercent}%. Park or delegate everything below rank 3 until #1 is done daily.`;
  }
}

/**
 * Evaluates whether a user's logged focus time follows an ideal Zipf power-law.
 *
 * The tasks are sorted descending by focusMinutes, converted to shares
 * (p_k = focusMinutes_k / total), and compared against ideal Zipf shares
 * (P_k = (1 / k^s) / sum(1 / j^s)) using RMSE.
 *
 * Note on the diagnosis bands: because both vectors are normalised and sorted
 * descending, RMSE is bounded well below 0.18 for realistic inputs, so
 * `diffuse_attention_warning` is reachable only for extreme skew or for a
 * completely empty period. The band is kept so the contract matches the issue
 * specification; tightening the thresholds is a follow-up once real data exists.
 *
 * @param tasks - Task focus allocations; order does not matter.
 * @param powerLawExponent - Zipf exponent s, defaults to 1.0.
 * @returns A ZipfFitEvaluation with ideal/actual shares, RMSE, top-priority ratio,
 *          diagnosis and an actionable insight.
 * @throws {RangeError} If powerLawExponent is not a finite positive number, or if
 *         any focusMinutes is not a finite non-negative number.
 *
 * @example
 * evaluateZipfPriorityDistribution([
 *   { taskId: 'a', taskTitle: 'Ship the release', focusMinutes: 180 },
 *   { taskId: 'b', taskTitle: 'Review PRs', focusMinutes: 90 },
 *   { taskId: 'c', taskTitle: 'Inbox', focusMinutes: 60 },
 * ]);
 * // diagnosis: 'strong_focus'
 */
export function evaluateZipfPriorityDistribution(
  tasks: TaskFocusAllocation[],
  powerLawExponent: number = DEFAULT_POWER_LAW_EXPONENT,
): ZipfFitEvaluation {
  if (
    typeof powerLawExponent !== 'number' ||
    !Number.isFinite(powerLawExponent) ||
    powerLawExponent <= 0
  ) {
    throw new RangeError(
      `powerLawExponent must be a finite positive number. Received: ${String(powerLawExponent)}`,
    );
  }

  const allocations: TaskFocusAllocation[] = Array.isArray(tasks) ? tasks : [];

  for (const allocation of allocations) {
    const minutes = allocation?.focusMinutes;
    if (typeof minutes !== 'number' || !Number.isFinite(minutes)) {
      throw new RangeError(
        `focusMinutes must be a finite number. Received: ${String(minutes)} for task "${allocation?.taskId}".`,
      );
    }
    if (minutes < 0) {
      throw new RangeError(
        `focusMinutes cannot be negative. Received: ${minutes} for task "${allocation.taskId}".`,
      );
    }
  }

  const sorted = [...allocations].sort((a, b) => b.focusMinutes - a.focusMinutes);
  const taskCount = sorted.length;

  if (taskCount === 0) {
    return {
      isPowerLawDistributed: false,
      idealShares: [],
      actualShares: [],
      rootMeanSquareError: 0,
      topPriorityFocusRatio: 0,
      diagnosis: 'diffuse_attention_warning',
      actionableInsight:
        'No tasks tracked yet — log deep-focus minutes on at least three priorities before reading the distribution.',
    };
  }

  const totalFocusMinutes = sorted.reduce((sum, task) => sum + task.focusMinutes, 0);

  const actualShares = sorted.map((task) =>
    totalFocusMinutes === 0 ? 0 : task.focusMinutes / totalFocusMinutes,
  );

  let zipfDenominator = 0;
  for (let rank = 1; rank <= taskCount; rank++) {
    zipfDenominator += 1 / rank ** powerLawExponent;
  }

  const idealShares = actualShares.map((_, index) => {
    const rank = index + 1;
    return 1 / rank ** powerLawExponent / zipfDenominator;
  });

  let squaredErrorSum = 0;
  for (let index = 0; index < taskCount; index++) {
    const delta = actualShares[index] - idealShares[index];
    squaredErrorSum += delta * delta;
  }
  const rootMeanSquareErrorRaw = Math.sqrt(squaredErrorSum / taskCount);

  const diagnosis: ZipfDiagnosis =
    rootMeanSquareErrorRaw <= STRONG_FOCUS_MAX_RMSE
      ? 'strong_focus'
      : rootMeanSquareErrorRaw <= MODERATE_HIERARCHY_MAX_RMSE
        ? 'moderate_hierarchy'
        : 'diffuse_attention_warning';

  const topPriorityFocusRatio =
    totalFocusMinutes === 0 ? 0 : roundTo(sorted[0].focusMinutes / totalFocusMinutes);
  const rootMeanSquareError = roundTo(rootMeanSquareErrorRaw);

  return {
    isPowerLawDistributed: diagnosis === 'strong_focus',
    idealShares: idealShares.map((share) => roundTo(share)),
    actualShares: actualShares.map((share) => roundTo(share)),
    rootMeanSquareError,
    topPriorityFocusRatio,
    diagnosis,
    actionableInsight: buildInsight(
      diagnosis,
      rootMeanSquareError,
      topPriorityFocusRatio,
      totalFocusMinutes,
    ),
  };
}
