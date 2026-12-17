export interface FreezeBankState {
  tokens: number;
  maxCapacity?: number;
  lastAwardedMilestoneStreak?: number;
}

const DEFAULT_MAX_CAPACITY = 2;
const DEFAULT_EARN_EVERY_N_DAYS = 7;

function resolveValidatedState(state: FreezeBankState): {
  tokens: number;
  maxCapacity: number;
  lastAwardedMilestoneStreak: number;
} {
  const {
    tokens,
    maxCapacity = DEFAULT_MAX_CAPACITY,
    lastAwardedMilestoneStreak = 0,
  } = state;

  if (!Number.isSafeInteger(tokens) || tokens < 0) {
    throw new RangeError('tokens must be a non-negative safe integer');
  }
  if (!Number.isSafeInteger(maxCapacity) || maxCapacity <= 0) {
    throw new RangeError('maxCapacity must be a positive safe integer');
  }
  if (!Number.isSafeInteger(lastAwardedMilestoneStreak) || lastAwardedMilestoneStreak < 0) {
    throw new RangeError('lastAwardedMilestoneStreak must be a non-negative safe integer');
  }

  return {
    tokens: Math.min(tokens, maxCapacity),
    maxCapacity,
    lastAwardedMilestoneStreak,
  };
}

/** Accrue streak freeze tokens for newly reached milestone days, capped at maxCapacity. */
export function accrueFreezeTokens(
  state: FreezeBankState,
  streakDays: number,
  earnEveryNDays: number = DEFAULT_EARN_EVERY_N_DAYS,
): FreezeBankState {
  const { tokens, maxCapacity, lastAwardedMilestoneStreak } = resolveValidatedState(state);

  if (!Number.isSafeInteger(streakDays) || streakDays < 0) {
    throw new RangeError('streakDays must be a non-negative safe integer');
  }
  if (!Number.isSafeInteger(earnEveryNDays) || earnEveryNDays <= 0) {
    throw new RangeError('earnEveryNDays must be a positive safe integer');
  }

  const effectiveBaseline = streakDays < lastAwardedMilestoneStreak ? 0 : lastAwardedMilestoneStreak;
  const reachedMilestone = Math.floor(streakDays / earnEveryNDays) * earnEveryNDays;
  const baselineMilestones = Math.floor(effectiveBaseline / earnEveryNDays);
  const currentMilestones = Math.floor(streakDays / earnEveryNDays);
  const newlyEarned = Math.max(0, currentMilestones - baselineMilestones);

  return {
    tokens: Math.min(maxCapacity, tokens + newlyEarned),
    maxCapacity,
    lastAwardedMilestoneStreak:
      newlyEarned > 0 ? Math.max(effectiveBaseline, reachedMilestone) : effectiveBaseline,
  };
}

/** Redeem one freeze token for a planned rest day without mutating the input state. */
export function redeemFreezeToken(state: FreezeBankState): FreezeBankState {
  const { tokens, maxCapacity, lastAwardedMilestoneStreak } = resolveValidatedState(state);

  if (tokens < 1) {
    throw new RangeError('Cannot redeem freeze token: balance cannot become negative');
  }

  return {
    tokens: tokens - 1,
    maxCapacity,
    lastAwardedMilestoneStreak,
  };
}
