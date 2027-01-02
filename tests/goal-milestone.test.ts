import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { projectGoalMilestone, type SavingsGoalInput } from '../src/lib/finance/goal-milestone';

const base: SavingsGoalInput = { currentCents: 0, targetCents: 100_000, monthlyContributionCents: 30_000 };

describe('projectGoalMilestone: already reached', () => {
  for (const currentCents of [100_000, 150_000]) {
    it(`returns zero months for a balance of ${currentCents}`, () => {
      assert.deepStrictEqual(projectGoalMilestone({ ...base, currentCents, annualRatePercent: 5 }), {
        reachable: true,
        monthsRequired: 0,
        finalBalanceCents: currentCents,
        totalContributedCents: 0,
        totalInterestCents: 0,
      });
    });
  }
});

describe('projectGoalMilestone: simulation', () => {
  it('defaults to 0% interest', () => {
    assert.deepStrictEqual(projectGoalMilestone(base), {
      reachable: true,
      monthsRequired: 4,
      finalBalanceCents: 120_000,
      totalContributedCents: 120_000,
      totalInterestCents: 0,
    });
  });

  it('compounds monthly interest on the opening balance', () => {
    // 10000 + 100 + 5000 = 15100, then 15100 + 151 + 5000 = 20251.
    const result = projectGoalMilestone({
      currentCents: 10_000,
      targetCents: 20_000,
      monthlyContributionCents: 5_000,
      annualRatePercent: 12,
    });
    assert.deepStrictEqual(result, {
      reachable: true,
      monthsRequired: 2,
      finalBalanceCents: 20_251,
      totalContributedCents: 10_000,
      totalInterestCents: 251,
    });
  });

  it('rounds half a cent of interest up', () => {
    const result = projectGoalMilestone({
      currentCents: 50,
      targetCents: 51,
      monthlyContributionCents: 0,
      annualRatePercent: 12,
    });
    assert.strictEqual(result.monthsRequired, 1);
    assert.strictEqual(result.totalInterestCents, 1);
  });
});

describe('projectGoalMilestone: month cap', () => {
  it('stops at the default cap of 1200 months', () => {
    const result = projectGoalMilestone({ ...base, monthlyContributionCents: 0 });
    assert.strictEqual(result.reachable, false);
    assert.strictEqual(result.monthsRequired, 1200);
    assert.strictEqual(result.finalBalanceCents, 0);
  });

  it('reports partial progress at a custom cap', () => {
    assert.deepStrictEqual(projectGoalMilestone({ ...base, maxMonths: 2 }), {
      reachable: false,
      monthsRequired: 2,
      finalBalanceCents: 60_000,
      totalContributedCents: 60_000,
      totalInterestCents: 0,
    });
  });

  it('is reachable when the target is hit exactly on the last month', () => {
    const result = projectGoalMilestone({ ...base, targetCents: 60_000, maxMonths: 2 });
    assert.strictEqual(result.reachable, true);
    assert.strictEqual(result.monthsRequired, 2);
  });
});

describe('projectGoalMilestone: validation', () => {
  const centFields = ['currentCents', 'targetCents', 'monthlyContributionCents'] as const;
  for (const field of centFields) {
    it(`rejects invalid ${field}`, () => {
      for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        assert.throws(() => projectGoalMilestone({ ...base, [field]: value }), RangeError);
      }
    });
  }

  it('rejects invalid annualRatePercent', () => {
    for (const annualRatePercent of [-0.1, NaN, Infinity]) {
      assert.throws(() => projectGoalMilestone({ ...base, annualRatePercent }), RangeError);
    }
  });

  it('rejects invalid maxMonths', () => {
    for (const maxMonths of [0, -1, 1.5, NaN, Infinity]) {
      assert.throws(() => projectGoalMilestone({ ...base, maxMonths }), RangeError);
    }
  });

  it('throws if the balance would exceed the safe integer range', () => {
    assert.throws(
      () =>
        projectGoalMilestone({
          currentCents: Number.MAX_SAFE_INTEGER - 1,
          targetCents: Number.MAX_SAFE_INTEGER,
          monthlyContributionCents: 10,
        }),
      RangeError,
    );
  });
});
