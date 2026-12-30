function roundToFour(value: number): number {
  const rounded = Number(value.toFixed(4));
  return rounded === 0 ? 0 : rounded;
}

/**
 * Compute the Jaccard similarity index (|A ∩ B| / |A ∪ B|) for two sets.
 * Returns 1 when both sets are empty and 0 when exactly one set is empty.
 */
export function jaccardSimilarity<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  if (!(a instanceof Set) || !(b instanceof Set)) {
    throw new TypeError('Both arguments must be Set instances');
  }

  if (a.size === 0 && b.size === 0) {
    return 1;
  }
  if (a.size === 0 || b.size === 0) {
    return 0;
  }

  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  let intersection = 0;
  for (const item of smaller) {
    if (larger.has(item)) {
      intersection += 1;
    }
  }

  const union = a.size + b.size - intersection;
  return roundToFour(intersection / union);
}

/**
 * Compute the cosine similarity between two finite numeric vectors of equal length.
 * Returns 0 when either vector has zero magnitude.
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b)) {
    throw new TypeError('Both arguments must be arrays');
  }
  if (a.length !== b.length) {
    throw new RangeError('Vectors must have the same length');
  }

  let dot = 0;
  let normASq = 0;
  let normBSq = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i];
    const vb = b[i];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) {
      throw new RangeError('All vector elements must be finite numbers');
    }
    dot += va * vb;
    normASq += va * va;
    normBSq += vb * vb;
  }

  if (normASq === 0 || normBSq === 0) {
    return 0;
  }

  const raw = dot / (Math.sqrt(normASq) * Math.sqrt(normBSq));
  const clamped = Math.max(-1, Math.min(1, raw));
  return roundToFour(clamped);
}
