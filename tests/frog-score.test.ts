import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFrogScore,
  rankMorningFrogTasks,
  type CandidateTask,
} from '../src/lib/discipline/frog-score';

function task(overrides: Partial<CandidateTask> & { id: string }): CandidateTask {
  return {
    title: overrides.id,
    cognitiveResistance: 5,
    impactScore: 5,
    isDueTodayOrOverdue: false,
    ...overrides,
  };
}

describe('calculateFrogScore', () => {
  it('applies the documented weights without the due bonus', () => {
    assert.strictEqual(
      calculateFrogScore(task({ id: 'a', cognitiveResistance: 1, impactScore: 1 })),
      9
    );
  });

  it('adds the 10 point bonus for tasks due today or overdue', () => {
    assert.strictEqual(
      calculateFrogScore(
        task({ id: 'a', cognitiveResistance: 1, impactScore: 1, isDueTodayOrOverdue: true })
      ),
      19
    );
  });

  it('caps the maximum score at 100', () => {
    assert.strictEqual(
      calculateFrogScore(
        task({ id: 'a', cognitiveResistance: 10, impactScore: 10, isDueTodayOrOverdue: true })
      ),
      100
    );
  });

  it('clamps resistance and impact outside the 1-10 scale', () => {
    const floor = calculateFrogScore(
      task({ id: 'a', cognitiveResistance: 0, impactScore: -8, estimatedMinutes: 30 })
    );
    const ceiling = calculateFrogScore(
      task({ id: 'b', cognitiveResistance: 42, impactScore: 99, estimatedMinutes: 30 })
    );
    assert.strictEqual(floor, 9);
    assert.strictEqual(ceiling, 90);
  });

  it('treats non-finite inputs as the floor of the scale instead of NaN', () => {
    const score = calculateFrogScore(
      task({ id: 'a', cognitiveResistance: Number.NaN, impactScore: Number.POSITIVE_INFINITY })
    );
    assert.strictEqual(score, 9);
    assert.ok(!Number.isNaN(score));
  });

  it('rounds to one decimal place', () => {
    assert.strictEqual(
      calculateFrogScore(task({ id: 'a', cognitiveResistance: 2.5, impactScore: 3 })),
      24.8
    );
    assert.strictEqual(
      calculateFrogScore(task({ id: 'b', cognitiveResistance: 3, impactScore: 4 })),
      31.5
    );
  });

  it('rejects a missing task object', () => {
    assert.throws(
      () => calculateFrogScore(null as unknown as CandidateTask),
      TypeError
    );
  });
});

describe('rankMorningFrogTasks', () => {
  const backlog: CandidateTask[] = [
    task({ id: 'email', cognitiveResistance: 2, impactScore: 3, estimatedMinutes: 15 }),
    task({ id: 'deck', cognitiveResistance: 9, impactScore: 9, isDueTodayOrOverdue: true, estimatedMinutes: 120 }),
    task({ id: 'refactor', cognitiveResistance: 7, impactScore: 6, estimatedMinutes: 90 }),
    task({ id: 'invoices', cognitiveResistance: 4, impactScore: 8, isDueTodayOrOverdue: true, estimatedMinutes: 45 }),
  ];

  it('sorts descending by score and marks only the top task as the primary frog', () => {
    const result = rankMorningFrogTasks(backlog);

    assert.strictEqual(result.totalCandidateCount, 4);
    assert.deepStrictEqual(
      result.rankedTasks.map((entry) => entry.id),
      ['deck', 'invoices', 'refactor', 'email']
    );
    assert.deepStrictEqual(
      result.rankedTasks.map((entry) => entry.rank),
      [1, 2, 3, 4]
    );
    assert.strictEqual(result.rankedTasks[0].isPrimaryFrog, true);
    assert.strictEqual(
      result.rankedTasks.slice(1).filter((entry) => entry.isPrimaryFrog).length,
      0
    );
    assert.strictEqual(result.primaryFrog?.id, 'deck');
    assert.strictEqual(result.primaryFrog?.frogScore, 91);
  });

  it('breaks score ties on the higher impact score', () => {
    const result = rankMorningFrogTasks([
      task({ id: 'low-impact', cognitiveResistance: 6, impactScore: 4, estimatedMinutes: 10 }),
      task({ id: 'high-impact', cognitiveResistance: 4, impactScore: 6, estimatedMinutes: 60 }),
    ]);

    assert.deepStrictEqual(
      result.rankedTasks.map((entry) => [entry.id, entry.frogScore]),
      [
        ['high-impact', 45],
        ['low-impact', 45],
      ]
    );
  });

  it('breaks remaining ties on the shorter estimate and pushes estimates last', () => {
    const result = rankMorningFrogTasks([
      task({ id: 'no-estimate', cognitiveResistance: 5, impactScore: 5 }),
      task({ id: 'long', cognitiveResistance: 5, impactScore: 5, estimatedMinutes: 90 }),
      task({ id: 'short', cognitiveResistance: 5, impactScore: 5, estimatedMinutes: 20 }),
    ]);

    assert.deepStrictEqual(
      result.rankedTasks.map((entry) => entry.id),
      ['short', 'long', 'no-estimate']
    );
  });

  it('keeps input order for fully tied tasks so the ranking is stable', () => {
    const result = rankMorningFrogTasks([
      task({ id: 'first', cognitiveResistance: 5, impactScore: 5 }),
      task({ id: 'second', cognitiveResistance: 5, impactScore: 5 }),
    ]);

    assert.deepStrictEqual(result.rankedTasks.map((entry) => entry.id), ['first', 'second']);
    assert.strictEqual(result.rankedTasks[0].isPrimaryFrog, true);
    assert.strictEqual(result.rankedTasks[1].isPrimaryFrog, false);
  });

  it('returns an empty result for an empty backlog', () => {
    assert.deepStrictEqual(rankMorningFrogTasks([]), {
      primaryFrog: null,
      rankedTasks: [],
      totalCandidateCount: 0,
    });
  });

  it('ranks a single task as the primary frog', () => {
    const result = rankMorningFrogTasks([task({ id: 'only', cognitiveResistance: 8, impactScore: 7 })]);

    assert.strictEqual(result.primaryFrog?.id, 'only');
    assert.strictEqual(result.primaryFrog?.rank, 1);
    assert.strictEqual(result.primaryFrog?.isPrimaryFrog, true);
    assert.strictEqual(result.totalCandidateCount, 1);
  });

  it('does not mutate the caller backlog', () => {
    const original = backlog.map((entry) => ({ ...entry }));
    const result = rankMorningFrogTasks(backlog);

    assert.deepStrictEqual(backlog, original);
    assert.notStrictEqual(result.rankedTasks[0], backlog[0]);
    assert.strictEqual(result.rankedTasks[0].frogScore >= result.rankedTasks[1].frogScore, true);
  });

  it('rejects a non-array backlog', () => {
    assert.throws(
      () => rankMorningFrogTasks(undefined as unknown as CandidateTask[]),
      TypeError
    );
  });
});

describe('frog score precision', () => {
  it('gives the same score to tasks with the same arithmetic total', () => {
    assert.strictEqual(calculateFrogScore(task({ id: 'wide', cognitiveResistance: 1.6, impactScore: 1.1 })), 12.2);
    assert.strictEqual(calculateFrogScore(task({ id: 'tall', cognitiveResistance: 1.2, impactScore: 1.5 })), 12.2);
  });
  it('ranks the higher impact task first when the scores are equal and no task is due', () => {
    const result = rankMorningFrogTasks([
      task({ id: 'low-impact', cognitiveResistance: 1.6, impactScore: 1.1 }),
      task({ id: 'high-impact', cognitiveResistance: 1.2, impactScore: 1.5 }),
    ]);
    assert.strictEqual(result.rankedTasks[0].frogScore, result.rankedTasks[1].frogScore);
    assert.deepStrictEqual(result.rankedTasks.map((t) => t.id), ['high-impact', 'low-impact']);
    assert.strictEqual(result.primaryFrog?.id, 'high-impact');
  });
});