/**
 * Yerkes-Dodson optimal arousal model (Yerkes & Dodson, 1908).
 *
 * Performance follows an inverted-U curve over arousal: it rises with urgency
 * and stake size up to a peak, then degrades once anxiety and cognitive load
 * take over. The peak shifts with task complexity, so routine work tolerates
 * intense countdown pressure while creative work needs a calmer pace.
 *
 * The module is pure arithmetic with no runtime dependencies, so the discipline
 * loop can tune countdown pacing and stake penalties deterministically.
 */

export type TaskComplexityLevel =
  | 'simple_routine'
  | 'moderate_structured'
  | 'complex_creative';

export type PerformanceZone =
  | 'under_stimulated'
  | 'optimal_flow'
  | 'over_anxious_choking';

export type TimerPacingSuggestion =
  | 'accelerated_countdown'
  | 'standard_pacing'
  | 'zen_hidden_clock';

export interface UrgencyParameters {
  complexity: TaskComplexityLevel;
  currentArousal: number; // 0 to 100 scale (stake size, deadline proximity, countdown tension)
}

export interface YerkesDodsonPerformanceReport {
  predictedPerformanceScore: number; // 0 to 100%
  optimalArousalTarget: number; // Target peak arousal level (0-100)
  performanceZone: PerformanceZone;
  recommendedStakeMultiplier: number; // e.g. 0.5x, 1.0x, 1.5x
  timerPacingSuggestion: TimerPacingSuggestion;
}

/**
 * Shape of the inverted-U curve: peak arousal per complexity tier, the
 * Gaussian width, and the half-width of the optimal flow band.
 */
export interface YerkesDodsonCurveConfig {
  readonly peakArousal: Readonly<Record<TaskComplexityLevel, number>>;
  readonly sigma: number;
  readonly zoneBand: number;
}

export const YERKES_DODSON_CONFIG: YerkesDodsonCurveConfig = Object.freeze({
  peakArousal: Object.freeze({
    simple_routine: 80,
    moderate_structured: 55,
    complex_creative: 35,
  }),
  sigma: 22,
  zoneBand: 15,
});

/** Stake nudge applied to steer the user back into the optimal flow band. */
const STAKE_MULTIPLIER_BY_ZONE: Readonly<Record<PerformanceZone, number>> = Object.freeze({
  under_stimulated: 1.5,
  optimal_flow: 1.0,
  over_anxious_choking: 0.5,
});

/** Countdown presentation matched to the current pressure zone. */
const TIMER_PACING_BY_ZONE: Readonly<Record<PerformanceZone, TimerPacingSuggestion>> = Object.freeze({
  under_stimulated: 'accelerated_countdown',
  optimal_flow: 'standard_pacing',
  over_anxious_choking: 'zen_hidden_clock',
});

function resolvePeakArousal(complexity: TaskComplexityLevel): number {
  const peak = YERKES_DODSON_CONFIG.peakArousal[complexity];

  if (typeof peak !== 'number') {
    throw new TypeError(
      `Unknown task complexity level: ${String(complexity)}. Expected one of ` +
        `${Object.keys(YERKES_DODSON_CONFIG.peakArousal).join(', ')}.`,
    );
  }

  return peak;
}

function assertArousalInBounds(currentArousal: number): void {
  if (typeof currentArousal !== 'number' || !Number.isFinite(currentArousal)) {
    throw new RangeError(
      `currentArousal must be a finite number between 0 and 100, received: ${String(currentArousal)}.`,
    );
  }

  if (currentArousal < 0 || currentArousal > 100) {
    throw new RangeError(
      `currentArousal must stay within [0, 100], received: ${currentArousal}.`,
    );
  }
}

/**
 * Gaussian performance curve centred on the optimal arousal for a tier.
 *
 * P(A) = round(100 * exp(-((A - mu)^2) / (2 * sigma^2)))
 */
function gaussianPerformanceScore(currentArousal: number, peakArousal: number): number {
  const { sigma } = YERKES_DODSON_CONFIG;
  const distance = currentArousal - peakArousal;
  const exponent = -(distance * distance) / (2 * sigma * sigma);
  const score = Math.round(100 * Math.exp(exponent));

  // Guard against floating point drift outside the documented 0-100 range.
  return Math.min(100, Math.max(0, score));
}

function resolveZone(currentArousal: number, peakArousal: number): PerformanceZone {
  const { zoneBand } = YERKES_DODSON_CONFIG;

  if (currentArousal < peakArousal - zoneBand) {
    return 'under_stimulated';
  }

  if (currentArousal > peakArousal + zoneBand) {
    return 'over_anxious_choking';
  }

  return 'optimal_flow';
}

/**
 * Evaluate how a task's current urgency level lands on the Yerkes-Dodson curve.
 *
 * @param params Task complexity tier and the current arousal level (0-100).
 * @returns Predicted performance, the target peak, the pressure zone, and the
 *   stake and pacing adjustments needed to reach the optimal flow band.
 * @throws {RangeError} When `currentArousal` is not a finite number in [0, 100].
 * @throws {TypeError} When `complexity` is not a known complexity tier.
 */
export function evaluateYerkesDodsonPerformance(
  params: UrgencyParameters,
): YerkesDodsonPerformanceReport {
  const { complexity, currentArousal } = params ?? ({} as UrgencyParameters);
  const optimalArousalTarget = resolvePeakArousal(complexity);

  assertArousalInBounds(currentArousal);

  const performanceZone = resolveZone(currentArousal, optimalArousalTarget);

  return {
    predictedPerformanceScore: gaussianPerformanceScore(currentArousal, optimalArousalTarget),
    optimalArousalTarget,
    performanceZone,
    recommendedStakeMultiplier: STAKE_MULTIPLIER_BY_ZONE[performanceZone],
    timerPacingSuggestion: TIMER_PACING_BY_ZONE[performanceZone],
  };
}
