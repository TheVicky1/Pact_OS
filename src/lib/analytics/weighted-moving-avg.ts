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

  // Leave room for rounding when the weighted sum approaches the finite limit.
  const scale = maximum >= Number.MAX_VALUE / 2 / sumWeights ? maximum : 1;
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
  if (n === 1) return { wma, slope: 0, direction: 'flat' };
  const midpoint = (n - 1) / 2;

  // Opposite offsets about the midpoint cancel the mean of the observations.
  function sumProducts(divisor: number): number {
    let sum = 0;
    for (let i = 0; i < Math.floor(n / 2); i++) {
      sum += (midpoint - i) * (values[n - 1 - i] / divisor - values[i] / divisor);
    }
    return sum;
  }

  // The sum of squared offsets for indices 0..n-1 is n(n²-1)/12.
  const denominator = (n * (n * n - 1)) / 12;
  // A huge midpoint can affect the average without contributing to the slope.
  // Preserve small differences and retry only if the numerator overflows.
  const numerator = sumProducts(1);
  const rawSlope = Number.isFinite(numerator)
    ? numerator / denominator
    : (sumProducts(scale) / denominator) * scale;
  const slope = roundToFour(rawSlope);
  return { wma, slope, direction: slope > 0 ? 'up' : slope < 0 ? 'down' : 'flat' };
}
