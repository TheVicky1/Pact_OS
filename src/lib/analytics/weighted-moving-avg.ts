export interface TrendAnalysis {
  wma: number;
  slope: number;
  direction: 'up' | 'down' | 'flat';
}

function roundToFour(value: number): number {
  const rounded = Number(value.toFixed(4));
  return rounded === 0 ? 0 : rounded;
}

function calculateAverage(values: readonly number[]) {
  const n = values.length;
  if (n === 0) {
    throw new RangeError('At least one observation is required');
  }

  const sumWeights = (n * (n + 1)) / 2;
  let maximum = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new RangeError('All observations must be finite');
    }
    maximum = Math.max(maximum, Math.abs(value));
  }

  // Scale only if the weighted sum could overflow for finite inputs.
  const scale = maximum > Number.MAX_VALUE / sumWeights ? maximum : 1;
  let weightedSum = 0;
  for (let i = 0; i < n; i++) {
    weightedSum += (values[i] / scale) * (i + 1);
  }
  return { wma: roundToFour((weightedSum / sumWeights) * scale), scale };
}

/** Values run from oldest to newest, with linear weights from 1 to n. */
export function calculateWeightedMovingAverage(values: readonly number[]): number {
  return calculateAverage(values).wma;
}

/** Fit a line to equally spaced observations and classify its rounded slope. */
export function analyzeTrendSlope(values: readonly number[]): TrendAnalysis {
  const { wma, scale } = calculateAverage(values);
  const n = values.length;
  const midpoint = (n - 1) / 2;
  let numerator = 0;
  let denominator = 0;

  // Opposite offsets about the midpoint cancel the mean of the observations.
  for (let i = 0; i < Math.floor(n / 2); i++) {
    const offset = midpoint - i;
    numerator += offset * (values[n - 1 - i] / scale - values[i] / scale);
    denominator += 2 * offset * offset;
  }

  const slope = n === 1 ? 0 : roundToFour((numerator / denominator) * scale);
  return { wma, slope, direction: slope > 0 ? 'up' : slope < 0 ? 'down' : 'flat' };
}
