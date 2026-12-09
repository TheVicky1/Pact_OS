import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  YERKES_DODSON_CONFIG,
  evaluateYerkesDodsonPerformance,
  type TaskComplexityLevel,
} from '../src/lib/discipline/yerkes-dodson';

const TIERS: TaskComplexityLevel[] = ['simple_routine', 'moderate_structured', 'complex_creative'];

function scoreAt(currentArousal: number, complexity: TaskComplexityLevel): number {
  return evaluateYerkesDodsonPerformance({ complexity, currentArousal }).predictedPerformanceScore;
}

describe('Yerkes-Dodson Optimal Arousal Model (yerkes-dodson.ts)', () => {
  describe('curve configuration', () => {
    it('fixes the peak arousal per complexity tier and the curve width', () => {
      assert.equal(YERKES_DODSON_CONFIG.peakArousal.simple_routine, 80);
      assert.equal(YERKES_DODSON_CONFIG.peakArousal.moderate_structured, 55);
      assert.equal(YERKES_DODSON_CONFIG.peakArousal.complex_creative, 35);
      assert.equal(YERKES_DODSON_CONFIG.sigma, 22);
      assert.equal(YERKES_DODSON_CONFIG.zoneBand, 15);
    });
  });

  describe('peak performance at the optimal arousal for each tier', () => {
    it('gives simple routine tasks their peak at high arousal (80)', () => {
      const report = evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal: 80 });

      assert.equal(report.optimalArousalTarget, 80);
      assert.equal(report.predictedPerformanceScore, 100);
      assert.equal(report.performanceZone, 'optimal_flow');
      assert.equal(report.recommendedStakeMultiplier, 1.0);
      assert.equal(report.timerPacingSuggestion, 'standard_pacing');
    });

    it('gives moderate structured tasks their peak at moderate arousal (55)', () => {
      const report = evaluateYerkesDodsonPerformance({ complexity: 'moderate_structured', currentArousal: 55 });

      assert.equal(report.optimalArousalTarget, 55);
      assert.equal(report.predictedPerformanceScore, 100);
      assert.equal(report.performanceZone, 'optimal_flow');
    });

    it('gives complex creative tasks their peak at low arousal (35)', () => {
      const report = evaluateYerkesDodsonPerformance({ complexity: 'complex_creative', currentArousal: 35 });

      assert.equal(report.optimalArousalTarget, 35);
      assert.equal(report.predictedPerformanceScore, 100);
      assert.equal(report.performanceZone, 'optimal_flow');
    });

    it('keeps predicted performance at or above 90% for every tier at its optimum', () => {
      for (const complexity of TIERS) {
        const { optimalArousalTarget, predictedPerformanceScore } =
          evaluateYerkesDodsonPerformance({ complexity, currentArousal: 50 });
        const atPeak = scoreAt(optimalArousalTarget, complexity);

        assert.ok(atPeak >= 90, `${complexity} should peak >= 90%, received ${atPeak}`);
        assert.ok(predictedPerformanceScore <= atPeak);
      }
    });
  });

  describe('pressure zones around the optimum', () => {
    it('treats the zoneBand edges as part of the optimal flow band', () => {
      assert.equal(evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal: 65 }).performanceZone, 'optimal_flow');
      assert.equal(evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal: 95 }).performanceZone, 'optimal_flow');
      assert.equal(scoreAt(65, 'simple_routine'), 79);
      assert.equal(scoreAt(95, 'simple_routine'), 79);
    });

    it('reports under_stimulated and asks for a bigger stake below the band', () => {
      const report = evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal: 64 });

      assert.equal(report.performanceZone, 'under_stimulated');
      assert.equal(report.predictedPerformanceScore, 77);
      assert.equal(report.recommendedStakeMultiplier, 1.5);
      assert.equal(report.timerPacingSuggestion, 'accelerated_countdown');
    });

    it('reports over_anxious_choking and hides the clock above the band', () => {
      const report = evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal: 96 });

      assert.equal(report.performanceZone, 'over_anxious_choking');
      assert.equal(report.predictedPerformanceScore, 77);
      assert.equal(report.recommendedStakeMultiplier, 0.5);
      assert.equal(report.timerPacingSuggestion, 'zen_hidden_clock');
    });

    it('drops complex creative tasks into over_anxious_choking under high arousal', () => {
      for (const currentArousal of [76, 80, 100]) {
        const report = evaluateYerkesDodsonPerformance({ complexity: 'complex_creative', currentArousal });

        assert.equal(report.performanceZone, 'over_anxious_choking');
        assert.equal(report.recommendedStakeMultiplier, 0.5);
        assert.ok(report.predictedPerformanceScore < 30);
      }

      assert.equal(scoreAt(80, 'complex_creative'), 12);
      assert.equal(scoreAt(76, 'complex_creative'), 18);
    });

    it('keeps complex creative tasks in flow at arousal a simple task finds flat', () => {
      assert.equal(evaluateYerkesDodsonPerformance({ complexity: 'complex_creative', currentArousal: 50 }).performanceZone, 'optimal_flow');
      assert.equal(evaluateYerkesDodsonPerformance({ complexity: 'complex_creative', currentArousal: 51 }).performanceZone, 'over_anxious_choking');
    });
  });

  describe('Gaussian curve shape', () => {
    it('matches the documented curve values', () => {
      assert.equal(scoreAt(80, 'simple_routine'), 100);
      assert.equal(scoreAt(0, 'simple_routine'), 0);
      assert.equal(scoreAt(0, 'moderate_structured'), 4);
      assert.equal(scoreAt(100, 'moderate_structured'), 12);
      assert.equal(scoreAt(40, 'moderate_structured'), 79);
      assert.equal(scoreAt(0, 'complex_creative'), 28);
    });

    it('rises monotonically up to the optimum and falls monotonically after it', () => {
      for (const complexity of TIERS) {
        const peak = YERKES_DODSON_CONFIG.peakArousal[complexity];

        for (let arousal = 0; arousal < peak; arousal += 1) {
          assert.ok(
            scoreAt(arousal, complexity) <= scoreAt(arousal + 1, complexity),
            `${complexity} must not dip between arousal ${arousal} and ${arousal + 1}`,
          );
        }

        for (let arousal = peak; arousal < 100; arousal += 1) {
          assert.ok(
            scoreAt(arousal, complexity) >= scoreAt(arousal + 1, complexity),
            `${complexity} must not rise past the optimum (${arousal} -> ${arousal + 1})`,
          );
        }
      }
    });

    it('strictly rewards climbing towards the optimum from 20 points below', () => {
      for (const complexity of TIERS) {
        const peak = YERKES_DODSON_CONFIG.peakArousal[complexity];

        assert.ok(scoreAt(peak, complexity) > scoreAt(Math.max(0, peak - 20), complexity));
        assert.ok(scoreAt(peak - 20, complexity) > scoreAt(Math.max(0, peak - 40), complexity));
      }
    });
  });

  describe('validation', () => {
    it('throws a descriptive RangeError when arousal leaves [0, 100]', () => {
      for (const currentArousal of [-0.1, 100.1, -50, 101]) {
        assert.throws(
          () => evaluateYerkesDodsonPerformance({ complexity: 'moderate_structured', currentArousal }),
          (error: unknown) =>
            error instanceof RangeError && error.message.includes('currentArousal'),
        );
      }
    });

    it('throws RangeError for non-finite arousal values', () => {
      for (const currentArousal of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        assert.throws(
          () => evaluateYerkesDodsonPerformance({ complexity: 'simple_routine', currentArousal }),
          RangeError,
        );
      }
    });

    it('throws TypeError for an unknown complexity tier', () => {
      assert.throws(
        () =>
          evaluateYerkesDodsonPerformance({
            // @ts-expect-error Testing invalid runtime input
            complexity: 'heroic_improvisation',
            currentArousal: 50,
          }),
        TypeError,
      );
    });
  });

  describe('purity', () => {
    it('returns identical reports for identical input and leaves the input untouched', () => {
      const params = { complexity: 'moderate_structured' as const, currentArousal: 70 };
      const first = evaluateYerkesDodsonPerformance(params);
      const second = evaluateYerkesDodsonPerformance(params);

      assert.deepEqual(first, second);
      assert.deepEqual(params, { complexity: 'moderate_structured', currentArousal: 70 });
      assert.equal(first.performanceZone, 'optimal_flow');
      assert.equal(first.predictedPerformanceScore, 79);
    });
  });
});
