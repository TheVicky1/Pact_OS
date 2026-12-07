export type RRuleFrequency = 'DAILY' | 'WEEKLY';
export type RRuleWeekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';

export interface ParsedRRule {
  freq: RRuleFrequency;
  interval: number;
  count?: number;
  until?: Date;
  byDay?: RRuleWeekday[];
}

const WEEKDAYS: readonly RRuleWeekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const WEEKDAY_INDEX: Record<RRuleWeekday, number> = {
  MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6,
};

function parsePositiveInt(raw: string, label: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new RangeError(`${label} must be a positive integer.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a safe positive integer.`);
  }
  return value;
}

function parseUntilUtc(raw: string): Date {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/.exec(raw);
  if (!m) throw new RangeError('UNTIL must be YYYYMMDD or YYYYMMDDTHHMMSSZ.');
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const hasTime = m[4] !== undefined;
  const h = hasTime ? Number(m[4]) : 23;
  const mi = hasTime ? Number(m[5]) : 59;
  const s = hasTime ? Number(m[6]) : 59;
  const ms = hasTime ? 0 : 999;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) {
    throw new RangeError('UNTIL contains out-of-range date/time fields.');
  }
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi, s, ms));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    throw new RangeError('UNTIL is not a valid calendar date.');
  }
  return dt;
}

function parseByDay(raw: string): RRuleWeekday[] {
  if (!raw) throw new RangeError('BYDAY must not be empty.');
  const seen = new Set<RRuleWeekday>();
  for (const part of raw.split(',')) {
    if (!WEEKDAYS.includes(part as RRuleWeekday)) {
      throw new RangeError(`Invalid BYDAY weekday: ${part}`);
    }
    seen.add(part as RRuleWeekday);
  }
  return WEEKDAYS.filter((d) => seen.has(d));
}

export function parseRRule(rrule: string): ParsedRRule {
  if (typeof rrule !== 'string') throw new TypeError('RRULE must be a string.');
  const cleaned = rrule.trim().replace(/^RRULE:/i, '');
  if (!cleaned) throw new RangeError('RRULE must not be empty.');
  const seen = new Set<string>();
  let freq: RRuleFrequency | undefined;
  let interval = 1;
  let count: number | undefined;
  let until: Date | undefined;
  let byDay: RRuleWeekday[] | undefined;

  for (const part of cleaned.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0 || eq === part.length - 1) throw new RangeError(`Malformed RRULE part: ${part}`);
    const key = part.slice(0, eq).toUpperCase();
    const val = part.slice(eq + 1).toUpperCase();
    if (seen.has(key)) throw new RangeError(`Duplicate RRULE key: ${key}`);
    seen.add(key);
    if (key === 'FREQ') {
      if (val !== 'DAILY' && val !== 'WEEKLY') throw new RangeError(`Unsupported FREQ: ${val}`);
      freq = val;
    } else if (key === 'INTERVAL') interval = parsePositiveInt(val, 'INTERVAL');
    else if (key === 'COUNT') count = parsePositiveInt(val, 'COUNT');
    else if (key === 'UNTIL') until = parseUntilUtc(val);
    else if (key === 'BYDAY') byDay = parseByDay(val);
    else throw new RangeError(`Unsupported RRULE key: ${key}`);
  }

  if (!freq) throw new RangeError('RRULE must include FREQ.');
  if (count !== undefined && until !== undefined) {
    throw new RangeError('RRULE cannot specify both COUNT and UNTIL.');
  }
  return {
    freq,
    interval,
    ...(count !== undefined ? { count } : {}),
    ...(until !== undefined ? { until } : {}),
    ...(byDay !== undefined ? { byDay } : {}),
  };
}

function utcWeekdayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

function makeUtcDate(base: Date, dayOffset: number): Date {
  return new Date(Date.UTC(
    base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + dayOffset,
    base.getUTCHours(), base.getUTCMinutes(), base.getUTCSeconds(), base.getUTCMilliseconds(),
  ));
}

export function expandRRuleUtc(
  rrule: string,
  startDateUtc: Date,
  maxOccurrences = 100,
): Date[] {
  if (!(startDateUtc instanceof Date)) throw new TypeError('startDateUtc must be a Date.');
  if (Number.isNaN(startDateUtc.getTime())) throw new RangeError('startDateUtc must be valid.');
  if (!Number.isSafeInteger(maxOccurrences) || maxOccurrences < 0) {
    throw new RangeError('maxOccurrences must be a non-negative safe integer.');
  }

  const rule = parseRRule(rrule);
  const limit = rule.count !== undefined ? Math.min(rule.count, maxOccurrences) : maxOccurrences;
  const untilMs = rule.until?.getTime();
  const startMs = startDateUtc.getTime();
  const out: Date[] = [];
  if (limit === 0 || (untilMs !== undefined && startMs > untilMs)) return out;

  if (rule.freq === 'DAILY') {
    const allowed = rule.byDay ? new Set(rule.byDay.map((d) => WEEKDAY_INDEX[d])) : undefined;
    for (let step = 0; out.length < limit; step += rule.interval) {
      const dt = makeUtcDate(startDateUtc, step);
      if (untilMs !== undefined && dt.getTime() > untilMs) break;
      if (!allowed || allowed.has(utcWeekdayIndex(dt))) out.push(dt);
    }
    return out;
  }

  const startDow = utcWeekdayIndex(startDateUtc);
  const days = rule.byDay ?? [WEEKDAYS[startDow]!];
  for (let wk = 0; out.length < limit; wk++) {
    for (const wd of days) {
      const dt = makeUtcDate(startDateUtc, wk * rule.interval * 7 + WEEKDAY_INDEX[wd] - startDow);
      const ms = dt.getTime();
      if (ms < startMs) continue;
      if (untilMs !== undefined && ms > untilMs) return out;
      out.push(dt);
      if (out.length >= limit) return out;
    }
  }
  return out;
}
