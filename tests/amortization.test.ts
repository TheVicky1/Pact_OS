import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAmortizationSchedule,
  type AmortizationSchedule,
} from '../src/lib/finance/amortization';

function assertReconciles(schedule: AmortizationSchedule, principalCents: number): void {
  assert.strictEqual(schedule.entries.length > 0, true);
  assert.strictEqual(schedule.entries[schedule.entries.length - 1].remainingBalanceCents, 0);
  const principalPaid = schedule.entries.reduce((sum, e) => sum + e.principalCents, 0);
  const interestPaid = schedule.entries.reduce((sum, e) => sum + e.interestCents, 0);
  const payments = schedule.entries.reduce((sum, e) => sum + e.paymentCents, 0);
  assert.strictEqual(principalPaid, principalCents);
  assert.strictEqual(interestPaid, schedule.totalInterestCents);
  assert.strictEqual(payments, schedule.totalPaymentCents);
  assert.strictEqual(schedule.totalPaymentCents, principalCents + schedule.totalInterestCents);
  for (const e of schedule.entries) {
    assert.ok(Number.isSafeInteger(e.paymentCents));
    assert.ok(Number.isSafeInteger(e.principalCents));
    assert.ok(Number.isSafeInteger(e.interestCents));
    assert.ok(Number.isSafeInteger(e.remainingBalanceCents));
    assert.strictEqual(e.paymentCents, e.principalCents + e.interestCents);
  }
}

describe('buildAmortizationSchedule: 0% APR', () => {
  it('splits principal equally with the remainder in the final payment', () => {
    // 1000 cents over 3 months: 333, 333, 334.
    const schedule = buildAmortizationSchedule({ principalCents: 1000, annualRatePercent: 0, termMonths: 3 });
    assert.strictEqual(schedule.monthlyPaymentCents, 333);
    assert.strictEqual(schedule.totalInterestCents, 0);
    assert.deepStrictEqual(
      schedule.entries.map((e) => [e.paymentCents, e.principalCents, e.interestCents, e.remainingBalanceCents]),
      [
        [333, 333, 0, 667],
        [333, 333, 0, 334],
        [334, 334, 0, 0],
      ]
    );
    assertReconciles(schedule, 1000);
  });

  it('handles an exact division with no remainder', () => {
    const schedule = buildAmortizationSchedule({ principalCents: 120_000, annualRatePercent: 0, termMonths: 12 });
    assert.strictEqual(schedule.monthlyPaymentCents, 10_000);
    for (const e of schedule.entries) assert.strictEqual(e.paymentCents, 10_000);
    assertReconciles(schedule, 120_000);
  });

  it('supports a single-month term', () => {
    const schedule = buildAmortizationSchedule({ principalCents: 54_321, annualRatePercent: 0, termMonths: 1 });
    assert.deepStrictEqual(schedule.entries, [
      { month: 1, paymentCents: 54_321, principalCents: 54_321, interestCents: 0, remainingBalanceCents: 0 },
    ]);
  });
});

describe('buildAmortizationSchedule: positive APR', () => {
  it('accrues rounded monthly interest (12% APR = 1% per month)', () => {
    // 10000 cents, 12% APR, 2 months: payment = round(10000*0.01*1.01^2/0.0201) = 5075.
    // M1: interest 100, principal 4975, balance 5025. M2: interest 50 (50.25 rounds to 50),
    // principal clamped to 5025, payment 5075.
    const schedule = buildAmortizationSchedule({ principalCents: 10_000, annualRatePercent: 12, termMonths: 2 });
    assert.strictEqual(schedule.monthlyPaymentCents, 5075);
    assert.deepStrictEqual(
      schedule.entries.map((e) => [e.paymentCents, e.principalCents, e.interestCents, e.remainingBalanceCents]),
      [
        [5075, 4975, 100, 5025],
        [5075, 5025, 50, 0],
      ]
    );
    assert.strictEqual(schedule.totalInterestCents, 150);
    assertReconciles(schedule, 10_000);
  });

  it('reconciles a long mortgage-style schedule to exactly 0 cents', () => {
    // $200,000 at 6.5% for 360 months.
    const schedule = buildAmortizationSchedule({ principalCents: 20_000_000, annualRatePercent: 6.5, termMonths: 360 });
    assert.strictEqual(schedule.entries.length, 360);
    assertReconciles(schedule, 20_000_000);
    assert.ok(schedule.totalInterestCents > 0);
  });

  it('reconciles across varied rates and terms', () => {
    const cases: Array<[number, number, number]> = [
      [123_456, 5.25, 48],
      [9_999, 18.5, 24],
      [1, 99, 10],
      [500_000, 0.5, 6],
      [77_777, 3.7, 61],
    ];
    for (const [principal, rate, months] of cases) {
      const schedule = buildAmortizationSchedule({
        principalCents: principal,
        annualRatePercent: rate,
        termMonths: months,
      });
      assertReconciles(schedule, principal);
    }
  });

  it('guarantees a payment above the first month interest for tiny principals', () => {
    const schedule = buildAmortizationSchedule({ principalCents: 1, annualRatePercent: 500, termMonths: 12 });
    assertReconciles(schedule, 1);
    assert.strictEqual(schedule.entries[0].principalCents, 1);
  });

  it('stays numerically stable for tiny and huge annual rates', () => {
    const tinyRate = buildAmortizationSchedule({ principalCents: 10_000, annualRatePercent: 1e-14, termMonths: 2 });
    assert.ok(Number.isSafeInteger(tinyRate.monthlyPaymentCents));
    assertReconciles(tinyRate, 10_000);

    const hugeRate = buildAmortizationSchedule({ principalCents: 10_000, annualRatePercent: 10_000, termMonths: 360 });
    assert.ok(Number.isSafeInteger(hugeRate.monthlyPaymentCents));
    assertReconciles(hugeRate, 10_000);
  });

  it('throws RangeError when accumulated totals exceed safe integer range', () => {
    assert.throws(
      () => buildAmortizationSchedule({ principalCents: 9_007_199_254_740_990, annualRatePercent: 12, termMonths: 12 }),
      RangeError
    );
  });
});

describe('input validation', () => {
  it('rejects invalid principalCents with RangeError', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(
        () => buildAmortizationSchedule({ principalCents: bad, annualRatePercent: 5, termMonths: 12 }),
        RangeError
      );
    }
  });

  it('rejects invalid termMonths with RangeError', () => {
    for (const bad of [0, -3, 2.5, NaN, Infinity]) {
      assert.throws(
        () => buildAmortizationSchedule({ principalCents: 10_000, annualRatePercent: 5, termMonths: bad }),
        RangeError
      );
    }
  });

  it('rejects invalid annualRatePercent with RangeError', () => {
    for (const bad of [-0.01, -5, NaN, Infinity, -Infinity]) {
      assert.throws(
        () => buildAmortizationSchedule({ principalCents: 10_000, annualRatePercent: bad, termMonths: 12 }),
        RangeError
      );
    }
  });
});