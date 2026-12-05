/**
 * Critical Chain Timebox Safety Buffer & Parkinson's Law Mitigator
 *
 * Implements Goldratt's Critical Chain Project Management (CCPM) scheduling:
 *   1. Compresses individual task estimates by 30% (multiplier 0.70) to counter
 *      Parkinson's Law ("work expands to fill the time available").
 *   2. Aggregates task-level uncertainty into a centralized Root-Sum-Square (RSS)
 *      safety buffer appended to the sprint rather than padded per task.
 *
 * @module src/lib/focus/timebox-buffer
 */

export type TaskUncertainty = 'low' | 'medium' | 'high' | 'exploratory';

export interface PlannedTaskItem {
  id: string;
  name: string;
  estimatedMinutes: number;
  uncertainty?: TaskUncertainty; // default: 'medium'
}

export interface TimeboxAllocation {
  compressedTaskMinutes: number; // aggressive 50% probability estimate
  safetyBufferMinutes: number; // centralized contingency buffer
  totalTimeboxMinutes: number;
}

export interface SprintSchedulePlan {
  tasks: Array<{
    id: string;
    compressedMinutes: number;
    bufferContributionMinutes: number;
  }>;
  totalWorkMinutes: number;
  totalBufferMinutes: number;
  totalSprintMinutes: number;
  bufferRatioPercent: number; // buffer / total
}

const COMPRESSION_FACTOR = 0.70;
const DEFAULT_UNCERTAINTY: TaskUncertainty = 'medium';

const UNCERTAINTY_WEIGHTS: Record<TaskUncertainty, number> = {
  low: 0.15,
  medium: 0.25,
  high: 0.40,
  exploratory: 0.60,
};

function isTaskUncertainty(value: unknown): value is TaskUncertainty {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(UNCERTAINTY_WEIGHTS, value)
  );
}

/**
 * Calculates compressed task timeboxes and a centralized Critical Chain
 * Root-Sum-Square (RSS) safety buffer for a sprint of planned tasks.
 *
 * @param tasks - Non-empty readonly list of planned tasks with positive minute estimates.
 * @returns Pure schedule plan containing compressed tasks, centralized buffer, and totals.
 * @throws {RangeError} If `tasks` is empty or any task has a non-positive or non-finite estimate.
 */
export function calculateTimeboxBuffer(
  tasks: readonly PlannedTaskItem[]
): SprintSchedulePlan {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new RangeError('tasks must be a non-empty array of planned tasks.');
  }

  let totalWorkMinutes = 0;
  let sumSquaredContributions = 0;

  const scheduledTasks = tasks.map((task, index) => {
    const { id, estimatedMinutes } = task;

    if (
      typeof estimatedMinutes !== 'number' ||
      !Number.isFinite(estimatedMinutes) ||
      estimatedMinutes <= 0
    ) {
      throw new RangeError(
        `Task at index ${index} (id: "${id}") must have a positive finite estimatedMinutes, got: ${estimatedMinutes}`
      );
    }

    const uncertainty: unknown = task.uncertainty ?? DEFAULT_UNCERTAINTY;
    if (!isTaskUncertainty(uncertainty)) {
      throw new RangeError(
        `Task at index ${index} (id: "${id}") has invalid uncertainty level: ${String(uncertainty)}`
      );
    }

    const compressedMinutes = estimatedMinutes * COMPRESSION_FACTOR;
    const bufferContributionMinutes = estimatedMinutes * UNCERTAINTY_WEIGHTS[uncertainty];

    totalWorkMinutes += compressedMinutes;
    sumSquaredContributions += bufferContributionMinutes * bufferContributionMinutes;

    return {
      id,
      compressedMinutes,
      bufferContributionMinutes,
    };
  });

  const totalBufferMinutes = Math.round(Math.sqrt(sumSquaredContributions));
  const totalSprintMinutes = totalWorkMinutes + totalBufferMinutes;
  const bufferRatioPercent =
    totalSprintMinutes > 0 ? (totalBufferMinutes / totalSprintMinutes) * 100 : 0;

  return {
    tasks: scheduledTasks,
    totalWorkMinutes,
    totalBufferMinutes,
    totalSprintMinutes,
    bufferRatioPercent,
  };
}
