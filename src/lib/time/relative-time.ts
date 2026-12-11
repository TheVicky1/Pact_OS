export interface RelativeTimeOptions {
  /** Threshold in seconds below which the formatter returns "just now" (default: 30). */
  justNowThresholdSeconds?: number;
  /** Compact ("2h ago", "in 3d") vs verbose ("2 hours ago", "in 3 days"). Default: "compact". */
  style?: 'compact' | 'verbose';
}

function toEpochMs(value: Date | number, label: string): number {
  if (value instanceof Date) {
    const ms = value.getTime();
    if (!Number.isFinite(ms)) {
      throw new TypeError(`${label} must be a valid Date`);
    }
    return ms;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  throw new TypeError(`${label} must be a valid Date or finite number`);
}

const UNITS: ReadonlyArray<{
  maxSeconds: number;
  divisor: number;
  compact: string;
  singular: string;
  plural: string;
}> = [
  { maxSeconds: 60, divisor: 1, compact: 's', singular: 'second', plural: 'seconds' },
  { maxSeconds: 3600, divisor: 60, compact: 'm', singular: 'minute', plural: 'minutes' },
  { maxSeconds: 86400, divisor: 3600, compact: 'h', singular: 'hour', plural: 'hours' },
  { maxSeconds: 2592000, divisor: 86400, compact: 'd', singular: 'day', plural: 'days' },
  { maxSeconds: 31536000, divisor: 2592000, compact: 'mo', singular: 'month', plural: 'months' },
  { maxSeconds: Infinity, divisor: 31536000, compact: 'y', singular: 'year', plural: 'years' },
];

export function formatRelativeTime(
  target: Date | number,
  base?: Date | number,
  options?: RelativeTimeOptions,
): string {
  const targetMs = toEpochMs(target, 'target');
  const baseMs = base === undefined ? Date.now() : toEpochMs(base, 'base');

  const threshold = options?.justNowThresholdSeconds ?? 30;
  if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 0) {
    throw new RangeError('justNowThresholdSeconds must be a non-negative finite number');
  }

  const style = options?.style ?? 'compact';
  const diffSeconds = Math.round((targetMs - baseMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < threshold) {
    return 'just now';
  }

  const unit = UNITS.find((u) => absSeconds < u.maxSeconds) ?? UNITS[UNITS.length - 1];
  const value = Math.floor(absSeconds / unit.divisor);
  const isPast = diffSeconds < 0;

  if (style === 'verbose') {
    const word = value === 1 ? unit.singular : unit.plural;
    return isPast ? `${value} ${word} ago` : `in ${value} ${word}`;
  }

  return isPast ? `${value}${unit.compact} ago` : `in ${value}${unit.compact}`;
}
