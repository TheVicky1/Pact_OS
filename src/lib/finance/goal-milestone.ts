export interface SavingsGoalInput {
  currentCents: number;
  targetCents: number;
  monthlyContributionCents: number;
  /** Optional annual percentage rate (e.g., 4.5 for 4.5%). Default: 0. */
  annualRatePercent?: number;
  /** Safety cap on simulation months. Default: 1200 (100 years). */
  maxMonths?: number;
}

export interface GoalMilestoneProjection {
  reachable: boolean;
  monthsRequired: number;
  finalBalanceCents: number;
  totalContributedCents: number;
  totalInterestCents: number;
}

const DEFAULT_MAX_MONTHS = 1200;

function assertNonNegativeCents(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer.`);
  }
}

/**
 * Projects how many months a savings goal takes. Each month, interest on the
 * opening balance is rounded to whole cents, then the contribution is added.
 *
 * @throws {RangeError} on invalid input, or if the balance would leave the safe integer range.
 */
export function projectGoalMilestone(input: SavingsGoalInput): GoalMilestoneProjection {
  const {
    currentCents,
    targetCents,
    monthlyContributionCents,
    annualRatePercent = 0,
    maxMonths = DEFAULT_MAX_MONTHS,
  } = input;

  assertNonNegativeCents('currentCents', currentCents);
  assertNonNegativeCents('targetCents', targetCents);
  assertNonNegativeCents('monthlyContributionCents', monthlyContributionCents);
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) {
    throw new RangeError('annualRatePercent must be a non-negative finite number.');
  }
  if (!Number.isSafeInteger(maxMonths) || maxMonths <= 0) {
    throw new RangeError('maxMonths must be a positive safe integer.');
  }

  const monthlyRate = annualRatePercent / 100 / 12;
  let balance = currentCents;
  let months = 0;
  let totalContributed = 0;
  let totalInterest = 0;

  while (balance < targetCents && months < maxMonths) {
    const interest = Math.round(balance * monthlyRate);
    balance += interest + monthlyContributionCents;
    // A large rate or balance can overflow even when every input is valid.
    if (!Number.isSafeInteger(balance)) {
      throw new RangeError('Projected balance exceeded the safe integer range.');
    }
    totalInterest += interest;
    totalContributed += monthlyContributionCents;
    months += 1;
  }

  return {
    reachable: balance >= targetCents,
    monthsRequired: months,
    finalBalanceCents: balance,
    totalContributedCents: totalContributed,
    totalInterestCents: totalInterest,
  };
}
