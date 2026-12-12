import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLoudnessNormalization,
  DEFAULT_TARGET_LUFS,
  DEFAULT_MAX_TRUE_PEAK_DBFS,
} from '../src/lib/audio/lufs-loudness';

describe('calculateLoudnessNormalization', () => {
  it('computes the gain needed to reach the default -14 LUFS target', () => {
    const result = calculateLoudnessNormalization(-23);

    assert.equal(result.gainDb, 9);
    assert.equal(result.linearMultiplier, 2.8184);
    assert.equal(result.isPeakLimited, false);
  });

  it('accepts a custom target loudness', () => {
    const result = calculateLoudnessNormalization(-23, -18);

    assert.equal(result.gainDb, 5);
    assert.equal(result.linearMultiplier, 1.7783);
    assert.equal(result.isPeakLimited, false);
  });

  it('attenuates material louder than the target', () => {
    const result = calculateLoudnessNormalization(-10);

    assert.equal(result.gainDb, -4);
    assert.equal(result.linearMultiplier, 0.631);
    assert.equal(result.isPeakLimited, false);
  });

  it('returns unity gain when already at the target', () => {
    const result = calculateLoudnessNormalization(-14);

    assert.deepEqual(result, {
      gainDb: 0,
      linearMultiplier: 1,
      isPeakLimited: false,
    });
  });

  it('caps the gain at the true-peak ceiling and flags the limit', () => {
    // +9 dB of gain would push a -3 dBFS peak to +6 dBFS; the -1 dBFS
    // ceiling only leaves 2 dB of headroom.
    const result = calculateLoudnessNormalization(-23, -14, -1, -3);

    assert.equal(result.gainDb, 2);
    assert.equal(result.linearMultiplier, 1.2589);
    assert.equal(result.isPeakLimited, true);
  });

  it('does not limit when the peak headroom covers the gain', () => {
    const result = calculateLoudnessNormalization(-23, -14, -1, -12);

    assert.equal(result.gainDb, 9);
    assert.equal(result.isPeakLimited, false);
  });

  it('does not limit when no true-peak measurement is given', () => {
    const result = calculateLoudnessNormalization(-23, -14, -1);

    assert.equal(result.gainDb, 9);
    assert.equal(result.isPeakLimited, false);
  });

  it('turns down material whose peak is already above the ceiling', () => {
    const result = calculateLoudnessNormalization(-23, -14, -1, 0);

    assert.equal(result.gainDb, -1);
    assert.equal(result.linearMultiplier, 0.8913);
    assert.equal(result.isPeakLimited, true);
  });

  it('exposes the default target and ceiling', () => {
    assert.equal(DEFAULT_TARGET_LUFS, -14);
    assert.equal(DEFAULT_MAX_TRUE_PEAK_DBFS, -1);
  });

  it('never rounds peak-limited gain above the true-peak ceiling', () => {
    // -1 - (-3.06) = 2.06 dB headroom; rounding up to 2.1 dB would push peak to -0.96 dBFS > -1 dBFS.
    const result = calculateLoudnessNormalization(-23, -14, -1, -3.06);

    assert.equal(result.gainDb, 2);
    assert.equal(result.isPeakLimited, true);
    assert.ok(-3.06 + result.gainDb <= -1);
    assert.equal(result.linearMultiplier, Math.round(10 ** (2.06 / 20) * 10_000) / 10_000);
  });

  it('rejects non-numeric, NaN, and non-finite loudness values', () => {
    const normalize = calculateLoudnessNormalization as (
      measured: unknown,
      target?: unknown,
      maxPeak?: unknown,
      measuredPeak?: unknown
    ) => ReturnType<typeof calculateLoudnessNormalization>;

    for (const value of ['-23', null, undefined, NaN, Infinity, -Infinity]) {
      assert.throws(() => normalize(value), TypeError);
    }
    // undefined is a valid "use the default" for the optional parameters,
    // so only non-numeric or non-finite values are rejected there.
    for (const value of ['-23', null, NaN, Infinity, -Infinity]) {
      assert.throws(() => normalize(-23, value), TypeError);
      assert.throws(() => normalize(-23, -14, value), TypeError);
      assert.throws(() => normalize(-23, -14, -1, value), TypeError);
    }
  });
});
