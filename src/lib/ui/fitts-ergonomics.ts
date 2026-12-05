export type DeviceContext =
  | 'desktop_mouse'
  | 'mobile_thumb'
  | 'tablet_stylus';

export type ErgonomicsRating =
  | 'optimal'
  | 'acceptable'
  | 'strenuous'
  | 'inaccessible';

export interface TargetDimensions {
  widthPx: number;
  heightPx: number;
  distancePx: number;
}

export interface FittsEvaluation {
  indexOfDifficultyBits: number;
  estimatedMovementTimeMs: number;
  meetsWcagMinimum: boolean;
  ergonomicsRating: ErgonomicsRating;
  recommendation: string;
}

export interface ThumbZoneEvaluation {
  zone: 'natural' | 'stretch' | 'hard_to_reach';
  penaltyMultiplier: number;
}

// Uses the issue's requested 44px minimum-dimension heuristic.
const WCAG_MINIMUM_TARGET_SIZE_PX = 44;

const DEVICE_COEFFICIENTS: Record<
  DeviceContext,
  { a: number; b: number }
> = {
  desktop_mouse: { a: 50, b: 150 },
  mobile_thumb: { a: 100, b: 200 },
  // Provisional fallback: the issue does not specify tablet-specific coefficients.
  tablet_stylus: { a: 50, b: 150 },
};

const RATING_THRESHOLDS = {
  optimal: 1.5,
  acceptable: 3,
  strenuous: 4.5,
} as const;

function validateTarget(target: TargetDimensions): void {
  const { widthPx, heightPx, distancePx } = target;

  if (
    !Number.isFinite(widthPx) ||
    !Number.isFinite(heightPx) ||
    !Number.isFinite(distancePx)
  ) {
    throw new RangeError('Target dimensions and distance must be finite numbers.');
  }

  if (widthPx <= 0 || heightPx <= 0) {
    throw new RangeError('Target width and height must be greater than zero.');
  }

  if (distancePx < 0) {
    throw new RangeError('Target distance cannot be negative.');
  }
}

function calculateIndexOfDifficulty(
  distancePx: number,
  targetWidthPx: number,
): number {
  return Math.log2(distancePx / targetWidthPx + 1);
}

function getErgonomicsRating(
  indexOfDifficultyBits: number,
): ErgonomicsRating {
  if (indexOfDifficultyBits <= RATING_THRESHOLDS.optimal) {
    return 'optimal';
  }

  if (indexOfDifficultyBits <= RATING_THRESHOLDS.acceptable) {
    return 'acceptable';
  }

  if (indexOfDifficultyBits <= RATING_THRESHOLDS.strenuous) {
    return 'strenuous';
  }

  return 'inaccessible';
}

function getRecommendation(
  rating: ErgonomicsRating,
  meetsWcagMinimum: boolean,
): string {
  if (!meetsWcagMinimum) {
    return 'Increase both target dimensions as needed so the minimum dimension is at least 44px.';
}

  switch (rating) {
    case 'optimal':
      return 'Target acquisition is easy. Maintain the current size and placement.';

    case 'acceptable':
      return 'Target acquisition is reasonable. Consider increasing the target size or reducing its distance.';

    case 'strenuous':
      return 'Target acquisition requires effort. Increase the target size or move it closer to the resting position.';

    case 'inaccessible':
      return 'Target acquisition is difficult. Significantly increase the target size and reposition it closer to the user.';
  }
}

/** Evaluate target acquisition difficulty, movement time, and target size. */
export function evaluateFittsTarget(
  target: TargetDimensions,
  device: DeviceContext = 'desktop_mouse',
): FittsEvaluation {
  validateTarget(target);

  const coefficients = DEVICE_COEFFICIENTS[device];
  // Use the smaller dimension as a conservative approximation because
  // the target's movement direction is not provided.
  const effectiveTargetWidth = Math.min(target.widthPx, target.heightPx);

  const indexOfDifficultyBits = calculateIndexOfDifficulty(
    target.distancePx,
    effectiveTargetWidth,
  );

  const estimatedMovementTimeMs = Math.round(
    coefficients.a + coefficients.b * indexOfDifficultyBits,
  );

  const meetsWcagMinimum =
    effectiveTargetWidth >= WCAG_MINIMUM_TARGET_SIZE_PX;

  const ergonomicsRating = getErgonomicsRating(indexOfDifficultyBits);

  return {
    indexOfDifficultyBits:
      Math.round(indexOfDifficultyBits * 1_000) / 1_000,
    estimatedMovementTimeMs,
    meetsWcagMinimum,
    ergonomicsRating,
    recommendation: getRecommendation(
      ergonomicsRating,
      meetsWcagMinimum,
    ),
  };
}

const THUMB_ZONE_THRESHOLDS = {
  natural: 0.4,
  stretch: 0.7,
} as const;

const THUMB_ZONE_PENALTIES = {
  natural: 1.0,
  stretch: 1.3,
  hard_to_reach: 1.6,
} as const;

/**
 * Evaluates how difficult a mobile target is to reach with the thumb.
 *
 * @param targetOffsetYPx Distance from the bottom of the viewport
 * (bottom-origin coordinate, in pixels).
 * @param viewportHeightPx Total viewport height in pixels.
 *
 * If using a top-origin DOM coordinate (e.g. getBoundingClientRect().top),
 * convert it using: viewportHeightPx - targetOffsetYPx.
 */
export function calculateMobileThumbZoneDifficulty(
  targetOffsetYPx: number,
  viewportHeightPx: number,
): ThumbZoneEvaluation {
  if (
    !Number.isFinite(targetOffsetYPx) ||
    !Number.isFinite(viewportHeightPx) ||
    viewportHeightPx <= 0 ||
    targetOffsetYPx < 0 ||
    targetOffsetYPx > viewportHeightPx
  ) {
    throw new RangeError('Thumb-zone coordinates must be within a valid viewport.');
  }

  const normalizedOffset = targetOffsetYPx / viewportHeightPx;

  if (normalizedOffset <= THUMB_ZONE_THRESHOLDS.natural) {
    return {
      zone: 'natural',
      penaltyMultiplier: THUMB_ZONE_PENALTIES.natural,
    };
  }

  if (normalizedOffset <= THUMB_ZONE_THRESHOLDS.stretch) {
    return {
      zone: 'stretch',
      penaltyMultiplier: THUMB_ZONE_PENALTIES.stretch,
    };
  }

  return {
    zone: 'hard_to_reach',
    penaltyMultiplier: THUMB_ZONE_PENALTIES.hard_to_reach,
  };
}