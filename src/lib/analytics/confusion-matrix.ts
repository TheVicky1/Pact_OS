
/**
 * Binary Prediction Confusion Matrix & Precision/Recall/F-Score Evaluator
 *
 * Evaluates binary classification performance using standard confusion
 * matrix counts (`tp`, `fp`, `fn`, `tn`) with strict non-negative safe integer
 * validation and zero-division guards.
 *
 * Zero external runtime dependencies.
 *
 * @module src/lib/analytics/confusion-matrix
 */

export interface ConfusionMatrixCounts {
  /** True positives: predicted positive and actually positive. */
  tp: number;
  /** False positives: predicted positive but actually negative. */
  fp: number;
  /** False negatives: predicted negative but actually positive. */
  fn: number;
  /** True negatives: predicted negative and actually negative. */
  tn: number;
}

export interface ConfusionMatrixMetrics {
  /** Total observations across all four cells (`tp + fp + fn + tn`). */
  total: number;
  /** Overall correctness `(tp + tn) / total`, or `0` when `total === 0`. */
  accuracy: number;
  /** Positive predictive value `tp / (tp + fp)`, or `0` when `tp + fp === 0`. */
  precision: number;
  /** True positive rate (sensitivity) `tp / (tp + fn)`, or `0` when `tp + fn === 0`. */
  recall: number;
  /** True negative rate `tn / (tn + fp)`, or `0` when `tn + fp === 0`. */
  specificity: number;
  /** Harmonic mean of precision and recall (`beta = 1`), or `0` when undefined. */
  f1Score: number;
  /** Weighted harmonic mean of precision and recall for the given `beta`, or `0` when undefined. */
  fBetaScore: number;
  /** Beta weight applied to `fBetaScore` (default `1`). */
  beta: number;
}

const COUNT_KEYS = ['tp', 'fp', 'fn', 'tn'] as const;
const DECIMAL_SCALE = 10_000;

/**
 * Validates that a confusion matrix cell count is a non-negative safe integer.
 */
function validateCount(
  value: unknown,
  field: keyof ConfusionMatrixCounts,
): number {
  if (typeof value !== 'number') {
    throw new TypeError(`${field} must be a number. Received: ${typeof value}`);
  }

  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(
      `${field} must be a non-negative safe integer. Received: ${value}`,
    );
  }

  return value === 0 ? 0 : value;
}

/**
 * Validates that `beta` is a finite strictly positive number.
 */
function validateBeta(beta: unknown): number {
  if (typeof beta !== 'number') {
    throw new TypeError(`beta must be a number. Received: ${typeof beta}`);
  }

  if (!Number.isFinite(beta) || beta <= 0) {
    throw new RangeError(
      `beta must be a finite positive number (> 0). Received: ${beta}`,
    );
  }

  return beta;
}

/**
 * Rounds a ratio in [0, 1] to 4 decimal places using a
 * half-ULP magnitude-aware floating-point correction.
 */
function roundTo4Decimals(value: number): number {
  if (value <= 0) {
    return 0;
  }

  const scaled = value * DECIMAL_SCALE;
  const correction = 0.5 * Number.EPSILON * Math.abs(scaled);
  const rounded = Math.round(scaled + correction) / DECIMAL_SCALE;

  return Math.min(1, Math.max(0, rounded));
}

/**
 * Performs division while returning `0` when the denominator is zero or non-positive.
 */
function safeDivide(numerator: number, denominator: number): number {
  if (denominator <= 0 || !Number.isFinite(denominator)) {
    return 0;
  }

  return numerator / denominator;
}

/**
 * Computes the unrounded F-beta score directly from confusion matrix counts
 * to prevent intermediate rounding drift.
 */
function computeFBeta(
  tp: number,
  fp: number,
  fn: number,
  beta: number,
): number {
  if (tp === 0) {
    return 0;
  }

  const betaSquared = beta * beta;

  if (!Number.isFinite(betaSquared)) {
    // Limit as beta -> Infinity approaches recall.
    return safeDivide(tp, tp + fn);
  }

  const weightedTp = (1 + betaSquared) * tp;
  const denominator = weightedTp + betaSquared * fn + fp;

  if (!Number.isFinite(denominator)) {
    const precision = safeDivide(tp, tp + fp);
    const recall = safeDivide(tp, tp + fn);

    return safeDivide(
      (1 / betaSquared + 1) * precision * recall,
      precision + recall / betaSquared,
    );
  }

  return safeDivide(weightedTp, denominator);
}

/**
 * Evaluates Accuracy, Precision, Recall, Specificity, F1, and F-beta scores
 * from binary confusion matrix counts.
 *
 * All four counts (`tp`, `fp`, `fn`, `tn`) must be non-negative safe integers.
 * The combined total must also be a safe integer.
 * Any metric whose denominator is `0` returns `0` cleanly, and all computed
 * metrics are rounded to 4 decimal places.
 *
 * @param counts - Confusion matrix cell counts (`tp`, `fp`, `fn`, `tn`).
 * @param beta - Weight of recall relative to precision in `fBetaScore` (default: `1`).
 * @returns Rounded evaluation metrics and validated total sample count.
 * @throws {TypeError} If `counts` is not a non-null object or inputs have wrong types.
 * @throws {RangeError} If any count or the combined total is not a safe non-negative integer, or beta is not finite and positive.
 */
export function evaluateConfusionMatrix(
  counts: ConfusionMatrixCounts,
  beta: number = 1,
): ConfusionMatrixMetrics {
  if (counts === null || typeof counts !== 'object' || Array.isArray(counts)) {
    throw new TypeError('counts must be a non-null object');
  }

  const validated = {
    tp: 0,
    fp: 0,
    fn: 0,
    tn: 0,
  };

  for (const key of COUNT_KEYS) {
    validated[key] = validateCount(counts[key], key);
  }

  const validBeta = validateBeta(beta);
  const { tp, fp, fn, tn } = validated;

  const total = tp + fp + fn + tn;

  if (!Number.isSafeInteger(total)) {
    throw new RangeError(
      'The total number of observations must be a safe integer.',
    );
  }

  const accuracy = roundTo4Decimals(safeDivide(tp + tn, total));
  const precision = roundTo4Decimals(safeDivide(tp, tp + fp));
  const recall = roundTo4Decimals(safeDivide(tp, tp + fn));
  const specificity = roundTo4Decimals(safeDivide(tn, tn + fp));

  const fBetaScore = roundTo4Decimals(
    computeFBeta(tp, fp, fn, validBeta),
  );

  const f1Score =
    validBeta === 1
      ? fBetaScore
      : roundTo4Decimals(computeFBeta(tp, fp, fn, 1));

  return {
    total,
    accuracy,
    precision,
    recall,
    specificity,
    f1Score,
    fBetaScore,
    beta: validBeta,
  };
}
