export interface ParsedIsoDuration {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

export interface IsoDurationParts extends ParsedIsoDuration {
  weeks: number;
}

const SECONDS_PER_WEEK = 604800;
const SECONDS_PER_DAY = 86400;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;

function parseComponent(value: string | undefined): number {
  if (value === undefined) {
    return 0;
  }

  const component = Number(value);
  if (!Number.isSafeInteger(component)) {
    throw new RangeError('Duration components must be safe integers.');
  }

  return component;
}

function addSeconds(total: number, value: number, multiplier: number): number {
  if (value > Math.floor((Number.MAX_SAFE_INTEGER - total) / multiplier)) {
    throw new RangeError('Duration exceeds the maximum safe integer in seconds.');
  }

  return total + value * multiplier;
}

function getTotalSeconds(parts: Omit<IsoDurationParts, 'totalSeconds'>): number {
  let total = 0;
  total = addSeconds(total, parts.weeks, SECONDS_PER_WEEK);
  total = addSeconds(total, parts.days, SECONDS_PER_DAY);
  total = addSeconds(total, parts.hours, SECONDS_PER_HOUR);
  total = addSeconds(total, parts.minutes, SECONDS_PER_MINUTE);
  return addSeconds(total, parts.seconds, 1);
}

export function parseIsoDuration(iso: string): IsoDurationParts {
  if (typeof iso !== 'string') {
    throw new TypeError('Duration must be a string.');
  }

  const match = /^P(?:(\d+)W|(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/.exec(iso);
  if (!match) {
    throw new RangeError('Invalid ISO 8601 duration.');
  }

  const [weeks, days, hours, minutes, seconds] = [
    parseComponent(match[1]),
    parseComponent(match[2]),
    parseComponent(match[3]),
    parseComponent(match[4]),
    parseComponent(match[5]),
  ];

  const hasDurationComponent = [match[1], match[2], match[3], match[4], match[5]]
    .some((component) => component !== undefined);
  const hasTimeComponent = [match[3], match[4], match[5]]
    .some((component) => component !== undefined);

  if (!hasDurationComponent || (iso.includes('T') && !hasTimeComponent)) {
    throw new RangeError('Invalid ISO 8601 duration.');
  }

  const parts = { weeks, days, hours, minutes, seconds };
  return { ...parts, totalSeconds: getTotalSeconds(parts) };
}

export function isoDurationToSeconds(iso: string): number {
  return getTotalSeconds(parseIsoDuration(iso));
}

export function formatSecondsToIsoDuration(totalSeconds: number): string {
  if (typeof totalSeconds !== 'number') {
    throw new TypeError('Total seconds must be a number.');
  }
  if (!Number.isSafeInteger(totalSeconds) || totalSeconds < 0) {
    throw new RangeError('Total seconds must be a non-negative safe integer.');
  }

  let remaining = totalSeconds;
  const days = Math.floor(remaining / SECONDS_PER_DAY);
  remaining %= SECONDS_PER_DAY;

  const hours = Math.floor(remaining / SECONDS_PER_HOUR);
  remaining %= SECONDS_PER_HOUR;

  const minutes = Math.floor(remaining / SECONDS_PER_MINUTE);
  const seconds = remaining % SECONDS_PER_MINUTE;

  let result = days > 0 ? `P${days}D` : 'P';
  if (hours > 0 || minutes > 0 || seconds > 0 || days === 0) {
    result += 'T';
    if (hours > 0) {
      result += `${hours}H`;
    }
    if (minutes > 0) {
      result += `${minutes}M`;
    }
    if (seconds > 0 || (days === 0 && hours === 0 && minutes === 0)) {
      result += `${seconds}S`;
    }
  }

  return result;
}

export function formatIsoDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds)) {
    throw new TypeError('Total seconds must be a finite number.');
  }

  return formatSecondsToIsoDuration(totalSeconds);
}
