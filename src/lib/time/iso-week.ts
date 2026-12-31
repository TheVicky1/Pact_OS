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

export function getIsoWeekInfo(date: Date): IsoWeekInfo {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('Input must be a valid Date.');
  }

  const thursdayUtc = new Date(0);
  thursdayUtc.setUTCFullYear(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const isoDayOfWeek = thursdayUtc.getUTCDay() || 7;
  thursdayUtc.setUTCDate(thursdayUtc.getUTCDate() + 4 - isoDayOfWeek);

  const isoYear = thursdayUtc.getUTCFullYear();
  const equivalentYear = (((isoYear % 400) + 400) % 400) + 2000;
  const dayOfYear =
    Math.round(
      (Date.UTC(equivalentYear, thursdayUtc.getUTCMonth(), thursdayUtc.getUTCDate()) -
        Date.UTC(equivalentYear, 0, 1)) /
        MS_PER_DAY,
    ) + 1;
  const isoWeek = Math.ceil(dayOfYear / 7);

  const yearSign = isoYear < 0 ? '-' : '';
  const formattedYear = `${yearSign}${String(Math.abs(isoYear)).padStart(4, '0')}`;
  const formatted = `${formattedYear}-W${String(isoWeek).padStart(2, '0')}`;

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
