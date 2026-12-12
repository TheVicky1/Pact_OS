/**
 * EBU R128 / ITU-R BS.1770 loudness gain normalizer.
 *
 * Computes the gain (in dB and as a linear amplitude multiplier) needed to
 * bring a soundscape measured at `measuredLufs` up or down to a target
 * loudness, without letting the true peak exceed a ceiling. PACT's focus
 * soundscapes (rain, brown noise, binaural tones) should play at a
 * consistent perceived volume without clipping.
 *
 * This is a pure calculator: it measures nothing and reads no audio. Pass
 * in loudness and true-peak values measured elsewhere.
 */

export const DEFAULT_TARGET_LUFS = -14;
export const DEFAULT_MAX_TRUE_PEAK_DBFS = -1;

export interface LoudnessNormalization {
  /** Gain to apply, in dB (positive boosts, negative attenuates). */
  gainDb: number;
  /** Same gain as a linear amplitude multiplier. */
  linearMultiplier: number;
  /** True when the gain was capped by the true-peak ceiling. */
  isPeakLimited: boolean;
}

function assertNumber(value: unknown, name: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
}

export function calculateLoudnessNormalization(
  measuredLufs: number,
  targetLufs: number = DEFAULT_TARGET_LUFS,
  maxTruePeakDbfs: number = DEFAULT_MAX_TRUE_PEAK_DBFS,
  measuredTruePeakDbfs?: number
): LoudnessNormalization {
  assertNumber(measuredLufs, 'measuredLufs');
  assertNumber(targetLufs, 'targetLufs');
  assertNumber(maxTruePeakDbfs, 'maxTruePeakDbfs');
  if (measuredTruePeakDbfs !== undefined) {
    assertNumber(measuredTruePeakDbfs, 'measuredTruePeakDbfs');
  }

  let gainDb = targetLufs - measuredLufs;
  let isPeakLimited = false;

  if (measuredTruePeakDbfs !== undefined) {
    // Capping gain so the boosted peak stays at or below the ceiling.
    const peakHeadroomDb = maxTruePeakDbfs - measuredTruePeakDbfs;
    if (gainDb > peakHeadroomDb) {
      gainDb = peakHeadroomDb;
      isPeakLimited = true;
    }
  }

  // When peak-limited, floor to 0.1 dB so rounding never exceeds maxTruePeakDbfs.
  const rawRounded = isPeakLimited
    ? Math.floor(gainDb * 10) / 10
    : Math.round(gainDb * 10) / 10;
  const roundedGainDb = rawRounded === 0 ? 0 : rawRounded;
  const linearMultiplier = Math.round(10 ** (gainDb / 20) * 10_000) / 10_000;

  return { gainDb: roundedGainDb, linearMultiplier, isPeakLimited };
}
