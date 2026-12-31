/**
 * Selects a uniform random sample of up to `sampleSize` items from an iterable
 * in O(sampleSize) memory using Vitter's Algorithm R (reservoir sampling).
 */
export function reservoirSample<T>(
  items: Iterable<T>,
  sampleSize: number,
  randomFn?: () => number
): T[] {
  if (!Number.isSafeInteger(sampleSize) || sampleSize < 0) {
    throw new RangeError('sampleSize must be a non-negative safe integer');
  }
  if (randomFn !== undefined && typeof randomFn !== 'function') {
    throw new TypeError('randomFn must be a function');
  }

  const rng = randomFn ?? Math.random;
  if (sampleSize === 0) {
    return [];
  }

  const reservoir: T[] = [];
  let index = 0;

  for (const item of items) {
    if (index < sampleSize) {
      reservoir.push(item);
    } else {
      const value = rng();
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value >= 1) {
        throw new RangeError('randomFn must return a finite number in [0, 1)');
      }
      const replaceIndex = Math.floor(value * (index + 1));
      if (replaceIndex < sampleSize) {
        reservoir[replaceIndex] = item;
      }
    }
    index += 1;
  }

  return reservoir;
}
