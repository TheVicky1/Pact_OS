import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getIsoWeekInfo, getQuarterBounds } from '../src/lib/time/iso-week';

describe('getIsoWeekInfo', () => {
  it('computes ISO week info across year boundaries and 53-week years', () => {
    const cases: Array<[string, { isoYear: number; isoWeek: number; formatted: string }]> = [
      ['2025-12-29T00:00:00.000Z', { isoYear: 2026, isoWeek: 1, formatted: '2026-W01' }],
      ['2021-01-01T00:00:00.000Z', { isoYear: 2020, isoWeek: 53, formatted: '2020-W53' }],
      ['2026-12-31T00:00:00.000Z', { isoYear: 2026, isoWeek: 53, formatted: '2026-W53' }],
      ['2026-01-01T12:34:56.789Z', { isoYear: 2026, isoWeek: 1, formatted: '2026-W01' }],
      ['0050-06-15T00:00:00Z', { isoYear: 50, isoWeek: 24, formatted: '0050-W24' }],
    ];

    for (const [isoString, expected] of cases) {
      assert.deepStrictEqual(getIsoWeekInfo(new Date(isoString)), expected);
    }
  });

  it('handles extreme minimum Date and negative ISO years', () => {
    assert.deepStrictEqual(getIsoWeekInfo(new Date(-8640000000000000)), {
      isoYear: -271821,
      isoWeek: 16,
      formatted: '-271821-W16',
    });

    assert.deepStrictEqual(getIsoWeekInfo(new Date('0000-01-01T00:00:00Z')), {
      isoYear: -1,
      isoWeek: 52,
      formatted: '-0001-W52',
    });
  });

  it('transitions week on Sunday 23:59:59.999Z to Monday 00:00:00.000Z in UTC', () => {
    assert.deepStrictEqual(getIsoWeekInfo(new Date('2026-01-04T23:59:59.999Z')), {
      isoYear: 2026,
      isoWeek: 1,
      formatted: '2026-W01',
    });
    assert.deepStrictEqual(getIsoWeekInfo(new Date('2026-01-05T00:00:00.000Z')), {
      isoYear: 2026,
      isoWeek: 2,
      formatted: '2026-W02',
    });

    assert.deepStrictEqual(getIsoWeekInfo(new Date('2025-12-28T23:59:59.999Z')), {
      isoYear: 2025,
      isoWeek: 52,
      formatted: '2025-W52',
    });
    assert.deepStrictEqual(getIsoWeekInfo(new Date('2025-12-29T00:00:00.000Z')), {
      isoYear: 2026,
      isoWeek: 1,
      formatted: '2026-W01',
    });
  });

  it('does not mutate the input Date', () => {
    const originalMs = Date.UTC(2025, 11, 29, 15, 30, 0, 0);
    const input = new Date(originalMs);

    getIsoWeekInfo(input);

    assert.equal(input.getTime(), originalMs);
  });

  it('rejects invalid Date instances and non-Date values with TypeError', () => {
    assert.throws(() => getIsoWeekInfo(new Date('invalid')), TypeError);
    assert.throws(() => getIsoWeekInfo(new Date(Number.NaN)), TypeError);

    const invalidInputs: unknown[] = [null, undefined, '2026-01-01', 1767225600000, {}];
    for (const value of invalidInputs) {
      // @ts-expect-error Testing invalid runtime types
      assert.throws(() => getIsoWeekInfo(value), TypeError);
    }
  });
});

describe('getQuarterBounds', () => {
  it('returns half-open UTC millisecond bounds for all four quarters including Q4 rollover', () => {
    assert.deepStrictEqual(getQuarterBounds(2026, 1), {
      year: 2026,
      quarter: 1,
      startUtcMs: Date.UTC(2026, 0, 1, 0, 0, 0, 0),
      endUtcMs: Date.UTC(2026, 3, 1, 0, 0, 0, 0),
    });

    assert.deepStrictEqual(getQuarterBounds(2026, 2), {
      year: 2026,
      quarter: 2,
      startUtcMs: Date.UTC(2026, 3, 1, 0, 0, 0, 0),
      endUtcMs: Date.UTC(2026, 6, 1, 0, 0, 0, 0),
    });

    assert.deepStrictEqual(getQuarterBounds(2026, 3), {
      year: 2026,
      quarter: 3,
      startUtcMs: Date.UTC(2026, 6, 1, 0, 0, 0, 0),
      endUtcMs: Date.UTC(2026, 9, 1, 0, 0, 0, 0),
    });

    assert.deepStrictEqual(getQuarterBounds(2026, 4), {
      year: 2026,
      quarter: 4,
      startUtcMs: Date.UTC(2026, 9, 1, 0, 0, 0, 0),
      endUtcMs: Date.UTC(2027, 0, 1, 0, 0, 0, 0),
    });
  });

  it('supports minimum and maximum valid years and leap-year Q1 lengths', () => {
    const leapQ1 = getQuarterBounds(2024, 1);
    assert.equal(leapQ1.endUtcMs - leapQ1.startUtcMs, 91 * 86_400_000);

    const minBounds = getQuarterBounds(1970, 1);
    assert.equal(minBounds.startUtcMs, 0);
    assert.equal(minBounds.endUtcMs, Date.UTC(1970, 3, 1));

    const maxBounds = getQuarterBounds(9999, 4);
    assert.equal(maxBounds.startUtcMs, Date.UTC(9999, 9, 1));
    assert.equal(maxBounds.endUtcMs, Date.UTC(10000, 0, 1));
  });

  it('rejects years outside [1970, 9999] or non-integer years with RangeError', () => {
    const invalidYears = [
      1969,
      10000,
      2026.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const year of invalidYears) {
      assert.throws(() => getQuarterBounds(year, 1), RangeError);
    }

    // @ts-expect-error Testing invalid runtime types
    assert.throws(() => getQuarterBounds('2026', 1), RangeError);
  });

  it('rejects invalid quarters with RangeError', () => {
    const invalidQuarters = [0, 5, -1, 1.5, Number.NaN];

    for (const quarter of invalidQuarters) {
      // @ts-expect-error Testing invalid runtime values
      assert.throws(() => getQuarterBounds(2026, quarter), RangeError);
    }

    // @ts-expect-error Testing invalid runtime types
    assert.throws(() => getQuarterBounds(2026, '1'), RangeError);
  });
});
