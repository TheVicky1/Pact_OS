import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatIsoDuration,
  formatSecondsToIsoDuration,
  isoDurationToSeconds,
  type ParsedIsoDuration,
  parseIsoDuration,
} from '../src/lib/time/iso-duration';

describe('parseIsoDuration', () => {
  it('parses supported ISO 8601 duration forms', () => {
    const cases = [
      ['PT0S', { weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 }],
      ['PT45M', { weeks: 0, days: 0, hours: 0, minutes: 45, seconds: 0, totalSeconds: 2700 }],
      ['PT1H30M', { weeks: 0, days: 0, hours: 1, minutes: 30, seconds: 0, totalSeconds: 5400 }],
      ['P1DT12H', { weeks: 0, days: 1, hours: 12, minutes: 0, seconds: 0, totalSeconds: 129600 }],
      ['P2W', { weeks: 2, days: 0, hours: 0, minutes: 0, seconds: 0, totalSeconds: 1209600 }],
      ['P1D', { weeks: 0, days: 1, hours: 0, minutes: 0, seconds: 0, totalSeconds: 86400 }],
    ] as const;

    for (const [iso, expected] of cases) {
      assert.deepStrictEqual(parseIsoDuration(iso), expected);
    }
  });

  it('rejects malformed, unsupported, or out-of-order duration strings', () => {
    const malformed = [
      '',
      'P',
      'PT',
      '1H30M',
      'PT-5M',
      'P1DT',
      'PT1S1M',
      'PT1H1H',
      'P1W1D',
      'P1M',
      'PT1.5S',
    ];

    for (const iso of malformed) {
      assert.throws(() => parseIsoDuration(iso), RangeError, iso);
    }
  });

  it('rejects non-string input with TypeError', () => {
    const invalidValues: unknown[] = [null, undefined, 1, {}, true];

    for (const value of invalidValues) {
      // @ts-expect-error Testing invalid runtime types
      assert.throws(() => parseIsoDuration(value), TypeError);
    }
  });

  it('rejects components and totals that exceed safe integer seconds', () => {
    assert.throws(() => parseIsoDuration('PT9007199254740992S'), RangeError);
    assert.throws(() => parseIsoDuration('P9007199254740991D'), RangeError);
  });

  it('exposes the requested parsed shape with an exact total in seconds', () => {
    const parsed: ParsedIsoDuration = parseIsoDuration('P1DT2H5S');

    assert.deepStrictEqual(parsed, {
      weeks: 0,
      days: 1,
      hours: 2,
      minutes: 0,
      seconds: 5,
      totalSeconds: 93605,
    });
  });
});

describe('isoDurationToSeconds', () => {
  it('converts every supported unit with the correct number of seconds', () => {
    assert.equal(isoDurationToSeconds('P1W'), 604800);
    assert.equal(isoDurationToSeconds('P1D'), 86400);
    assert.equal(isoDurationToSeconds('PT1H'), 3600);
    assert.equal(isoDurationToSeconds('PT1M'), 60);
    assert.equal(isoDurationToSeconds('PT1S'), 1);
    assert.equal(isoDurationToSeconds('P1DT1H30M15S'), 91815);
  });

  it('rejects non-string input with TypeError', () => {
    // @ts-expect-error Testing invalid runtime types
    assert.throws(() => isoDurationToSeconds(null), TypeError);
  });
});

describe('formatSecondsToIsoDuration', () => {
  it('formats seconds into canonical compact ISO durations', () => {
    const cases: Array<[number, string]> = [
      [0, 'PT0S'],
      [90, 'PT1M30S'],
      [3600, 'PT1H'],
      [90000, 'P1DT1H'],
      [604800, 'P7D'],
      [86461, 'P1DT1M1S'],
    ];

    for (const [seconds, expected] of cases) {
      assert.equal(formatSecondsToIsoDuration(seconds), expected);
    }
  });

  it('rejects non-number input with TypeError', () => {
    // @ts-expect-error Testing invalid runtime types
    assert.throws(() => formatSecondsToIsoDuration('90'), TypeError);
  });

  it('rejects negative, fractional, non-finite, and unsafe numbers', () => {
    const invalidValues = [
      -1,
      0.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ];

    for (const value of invalidValues) {
      assert.throws(() => formatSecondsToIsoDuration(value), RangeError);
    }
  });

  it('round-trips representative values through the largest safe integer', () => {
    const values = [
      ...Array.from({ length: 10001 }, (_, value) => value),
      604799,
      604800,
      86399,
      86400,
      90000,
      Number.MAX_SAFE_INTEGER - 1,
      Number.MAX_SAFE_INTEGER,
    ];

    for (const value of values) {
      const iso = formatSecondsToIsoDuration(value);
      assert.equal(isoDurationToSeconds(iso), value, `round trip for ${value}: ${iso}`);
    }
  });
});

describe('formatIsoDuration', () => {
  it('supports the issue examples and round-trips their total seconds', () => {
    const cases: Array<[number, string]> = [
      [0, 'PT0S'],
      [5400, 'PT1H30M'],
      [90000, 'P1DT1H'],
    ];

    for (const [seconds, expected] of cases) {
      assert.equal(formatIsoDuration(seconds), expected);
      assert.equal(parseIsoDuration(expected).totalSeconds, seconds);
    }
  });

  it('distinguishes non-finite and negative inputs', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.throws(() => formatIsoDuration(value), TypeError);
    }

    assert.throws(() => formatIsoDuration(-1), RangeError);
  });
});
