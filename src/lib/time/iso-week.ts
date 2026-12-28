export interface IsoWeekInfo {
  isoYear: number;
  isoWeek: number;
  /** Formatted ISO week string, e.g. "2026-W01". */
  formatted: string;
}

export interface QuarterBounds {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  startUtcMs: number;
  endUtcMs: number;
}

const MS_PER_DAY = 86_400_000;
const MIN_YEAR = 1970;
const MAX_YEAR = 9999;

function createUtcMidnight(year: number, month: number, day: number): Date {
  const utcDate = new Date(0);
  utcDate.setUTCFullYear(year, month, day);
  return utcDate;
}

export function getIsoWeekInfo(date: Date): IsoWeekInfo {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('Input must be a valid Date.');
  }

  const thursdayUtc = createUtcMidnight(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const isoDayOfWeek = thursdayUtc.getUTCDay() || 7;
  thursdayUtc.setUTCDate(thursdayUtc.getUTCDate() + 4 - isoDayOfWeek);

  const isoYear = thursdayUtc.getUTCFullYear();
  const isoYearStart = createUtcMidnight(isoYear, 0, 1);
  const dayOfYear = Math.round((thursdayUtc.getTime() - isoYearStart.getTime()) / MS_PER_DAY) + 1;
  const isoWeek = Math.ceil(dayOfYear / 7);

  const formatted = `${String(isoYear).padStart(4, '0')}-W${String(isoWeek).padStart(2, '0')}`;

  return {
    isoYear,
    isoWeek,
    formatted,
  };
}

export function getQuarterBounds(year: number, quarter: 1 | 2 | 3 | 4): QuarterBounds {
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
    throw new RangeError(`Year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }

  if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
    throw new RangeError('Quarter must be an integer between 1 and 4.');
  }

  const startMonth = (quarter - 1) * 3;
  const startUtcMs = Date.UTC(year, startMonth, 1);
  const endYear = quarter === 4 ? year + 1 : year;
  const endMonth = quarter === 4 ? 0 : startMonth + 3;
  const endUtcMs = Date.UTC(endYear, endMonth, 1);

  return {
    year,
    quarter,
    startUtcMs,
    endUtcMs,
  };
}
