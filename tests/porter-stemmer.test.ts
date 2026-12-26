import test from 'node:test';
import assert from 'node:assert/strict';
import { stemWord, stemTokens } from '../src/lib/search/porter-stemmer';

test('stemWord strips suffixes', () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ['running', 'run'],
    ['completed', 'complete'],
    ['hoping', 'hope'],
    ['classes', 'class'],
    ['stories', 'story'],
    ['tasks', 'task'],
    ['agreed', 'agree'],
    ['feed', 'feed'],
    ['relational', 'relate'],
    ['optimizer', 'optimize'],
    ['happiness', 'happy'],
    ['payment', 'pay'],
    ['readable', 'read'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(stemWord(input), expected, input);
  }
});

test('stemWord normalizes case, whitespace and short words', () => {
  assert.equal(stemWord('  RUNNING '), 'run');
  assert.equal(stemWord(' Go '), 'go');
  assert.equal(stemWord(''), '');
});

test('stemTokens deduplicates in first-occurrence order', () => {
  assert.deepEqual(stemTokens('Tasks running, task runs!'), ['task', 'run']);
  assert.deepEqual(stemTokens('Café'), ['cafe']);
  assert.deepEqual(stemTokens('  ...  '), []);
});

test('non-string input throws TypeError', () => {
  assert.throws(() => stemWord(42 as unknown as string), TypeError);
  assert.throws(() => stemTokens(null as unknown as string), TypeError);
});