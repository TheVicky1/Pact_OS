import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  accrueFreezeTokens,
  redeemFreezeToken,
  type FreezeBankState,
} from '../src/lib/discipline/streaks-freeze-bank';

describe('streaks-freeze-bank', () => {
  it('accrues tokens at milestone intervals and caps at default maxCapacity (2)', () => {
    const initial: FreezeBankState = { tokens: 0 };
    const after7 = accrueFreezeTokens(initial, 7);
    assert.strictEqual(after7.tokens, 1);
    assert.strictEqual(after7.maxCapacity, 2);
    assert.strictEqual(initial.tokens, 0);

    const after14 = accrueFreezeTokens(after7, 14);
    assert.strictEqual(after14.tokens, 2);

    const after21 = accrueFreezeTokens(after14, 21);
    assert.strictEqual(after21.tokens, 2);
  });

  it('supports custom earnEveryNDays and maxCapacity without mutating input', () => {
    const state: FreezeBankState = { tokens: 1, maxCapacity: 3 };
    const snapshot = { ...state };
    const next = accrueFreezeTokens(state, 10, 5);

    assert.deepStrictEqual(state, snapshot);
    assert.strictEqual(next.tokens, 3);
    assert.strictEqual(next.lastAwardedMilestoneStreak, 10);
  });

  it('does not double-award for the same milestone streak', () => {
    const first = accrueFreezeTokens({ tokens: 0 }, 7);
    const repeat = accrueFreezeTokens(first, 9);
    assert.strictEqual(repeat.tokens, 1);
  });

  it('redeems a freeze token immutably', () => {
    const state: FreezeBankState = { tokens: 2, maxCapacity: 2, lastAwardedMilestoneStreak: 14 };
    const next = redeemFreezeToken(state);
    assert.strictEqual(next.tokens, 1);
    assert.strictEqual(state.tokens, 2);
    assert.strictEqual(next.lastAwardedMilestoneStreak, 14);
  });

  it('throws RangeError on negative balances or invalid inputs', () => {
    assert.throws(() => redeemFreezeToken({ tokens: 0 }), RangeError);
    assert.throws(() => redeemFreezeToken({ tokens: -1 }), RangeError);
    assert.throws(() => accrueFreezeTokens({ tokens: -2 }, 7), RangeError);
    assert.throws(() => accrueFreezeTokens({ tokens: 0 }, -1), RangeError);
    assert.throws(() => accrueFreezeTokens({ tokens: 0 }, 7, 0), RangeError);
  });

  it('normalizes stored tokens above lowered maxCapacity consistently', () => {
    const overCap: FreezeBankState = { tokens: 5, maxCapacity: 2, lastAwardedMilestoneStreak: 14 };
    const afterRedeem = redeemFreezeToken(overCap);
    assert.strictEqual(afterRedeem.tokens, 1);

    const afterAccrue = accrueFreezeTokens(overCap, 21);
    assert.strictEqual(afterAccrue.tokens, 2);
  });

  it('does not regress lastAwardedMilestoneStreak or re-award when earnEveryNDays changes mid-streak', () => {
    const day7 = accrueFreezeTokens({ tokens: 0 }, 7, 7);
    assert.strictEqual(day7.lastAwardedMilestoneStreak, 7);

    const changedInterval = accrueFreezeTokens(day7, 8, 5);
    assert.strictEqual(changedInterval.tokens, 1);
    assert.strictEqual(changedInterval.lastAwardedMilestoneStreak, 7);

    const revertedInterval = accrueFreezeTokens(changedInterval, 9, 7);
    assert.strictEqual(revertedInterval.tokens, 1);
    assert.strictEqual(revertedInterval.lastAwardedMilestoneStreak, 7);
  });
});
