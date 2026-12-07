import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { expandRRuleUtc, parseRRule } from '../src/lib/time/recurrence-rrule';

describe('parseRRule', () => {
  it('parses DAILY and WEEKLY rules with optional parameters', () => {
    assert.deepStrictEqual(parseRRule('FREQ=DAILY'), { freq: 'DAILY', interval: 1 });
    assert.deepStrictEqual(parseRRule('RRULE:freq=weekly;interval=2;byday=FR,MO,WE;count=5'), {
      freq: 'WEEKLY', interval: 2, byDay: ['MO', 'WE', 'FR'], count: 5,
    });
  });

  it('parses UNTIL in basic date and UTC datetime formats', () => {
    const d1 = parseRRule('FREQ=DAILY;UNTIL=20260315');
    assert.equal(d1.until?.toISOString(), '2026-03-15T23:59:59.999Z');
    const d2 = parseRRule('FREQ=WEEKLY;UNTIL=20260315T093000Z');
    assert.equal(d2.until?.toISOString(), '2026-03-15T09:30:00.000Z');
  });

  it('rejects invalid frequencies, INTERVAL < 1, and malformed rules with RangeError', () => {
    const bad = [
      '', 'FREQ=MONTHLY', 'FREQ=YEARLY', 'FREQ=DAILY;INTERVAL=0',
      'FREQ=DAILY;INTERVAL=-2', 'FREQ=DAILY;COUNT=0', 'FREQ=WEEKLY;BYDAY=XX',
      'FREQ=DAILY;COUNT=2;UNTIL=20260315', 'FREQ=DAILY;FOO=BAR', 'FREQ=DAILY;UNTIL=20260230',
    ];
    for (const rule of bad) assert.throws(() => parseRRule(rule), RangeError, rule);
  });

  it('rejects non-string input with TypeError', () => {
    // @ts-expect-error Testing runtime type validation
    assert.throws(() => parseRRule(null), TypeError);
  });
});

describe('expandRRuleUtc', () => {
  it('expands DAILY rules with INTERVAL and COUNT in UTC', () => {
    const start = new Date('2026-01-10T08:00:00.000Z');
    const dates = expandRRuleUtc('FREQ=DAILY;INTERVAL=3;COUNT=4', start);
    assert.deepStrictEqual(dates.map((d) => d.toISOString()), [
      '2026-01-10T08:00:00.000Z', '2026-01-13T08:00:00.000Z',
      '2026-01-16T08:00:00.000Z', '2026-01-19T08:00:00.000Z',
    ]);
  });

  it('expands WEEKLY rules with BYDAY, INTERVAL, and UNTIL', () => {
    const start = new Date('2026-01-07T14:30:00.000Z');
    const dates = expandRRuleUtc('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR;UNTIL=20260123T143000Z', start);
    assert.deepStrictEqual(dates.map((d) => d.toISOString()), [
      '2026-01-07T14:30:00.000Z', '2026-01-09T14:30:00.000Z',
      '2026-01-19T14:30:00.000Z', '2026-01-21T14:30:00.000Z',
      '2026-01-23T14:30:00.000Z',
    ]);
  });

  it('caps infinite rules safely at maxOccurrences (default 100)', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const defaultCap = expandRRuleUtc('FREQ=DAILY', start);
    assert.equal(defaultCap.length, 100);
    assert.equal(defaultCap[99]?.toISOString(), '2026-04-10T00:00:00.000Z');
    const customCap = expandRRuleUtc('FREQ=WEEKLY;BYDAY=MO,TH', start, 5);
    assert.equal(customCap.length, 5);
  });

  it('handles years 0-99, huge intervals, and unreachable DAILY BYDAY cycles safely', () => {
    const year50 = new Date(0);
    year50.setUTCFullYear(50, 0, 1);
    year50.setUTCHours(0, 0, 0, 0);
    assert.equal(expandRRuleUtc('FREQ=DAILY;COUNT=1', year50)[0]?.getUTCFullYear(), 50);
    assert.equal(parseRRule('FREQ=DAILY;UNTIL=00500101').until?.getUTCFullYear(), 50);

    const huge = expandRRuleUtc('FREQ=DAILY;INTERVAL=1000000000;UNTIL=20261231T000000Z', new Date('2026-01-01T00:00:00.000Z'));
    assert.equal(huge.length, 1);

    const tuesday = new Date('2026-01-06T00:00:00.000Z');
    assert.deepStrictEqual(expandRRuleUtc('FREQ=DAILY;INTERVAL=7;BYDAY=MO;COUNT=1', tuesday), []);
  });
});
