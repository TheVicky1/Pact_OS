import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseImplementationIntention,
  validateIntentionClarity,
} from '../src/lib/discipline/implementation-intentions';

describe('parseImplementationIntention', () => {
  it('parses an if-then statement with an explicit time cue', () => {
    const result = parseImplementationIntention('If it is 7:00 AM, then I will write 500 words.');

    assert.equal(result.isValid, true);
    assert.equal(result.cue, 'it is 7:00 AM');
    assert.equal(result.action, 'write 500 words');
    assert.equal(result.cueCategory, 'time');
    assert.equal(result.normalizedStatement, 'If it is 7:00 AM, then I will write 500 words.');
    assert.deepEqual(result.validationErrors, []);
  });

  it('classifies an emotional cue and keeps the action intact', () => {
    const result = parseImplementationIntention(
      'If I feel distracted, then I will close Slack for 25 minutes.',
    );

    assert.equal(result.isValid, true);
    assert.equal(result.cueCategory, 'emotional_state');
    assert.equal(result.action, 'close Slack for 25 minutes');
    assert.equal(result.clarityScore, 100);
  });

  it('treats a when-clause with a delayed consequence as a preceding event', () => {
    const result = parseImplementationIntention('When the meeting ends, I will update the changelog.');

    assert.equal(result.isValid, true);
    assert.equal(result.cue, 'the meeting ends');
    assert.equal(result.cueCategory, 'preceding_event');
    assert.equal(result.action, 'update the changelog');
  });

  it('accepts an after-clause anchor without a then keyword', () => {
    const result = parseImplementationIntention(
      'After pouring my first coffee, I will review my top three tasks.',
    );

    assert.equal(result.isValid, true);
    assert.equal(result.cue, 'pouring my first coffee');
    assert.equal(result.cueCategory, 'preceding_event');
    assert.equal(
      result.normalizedStatement,
      'If pouring my first coffee, then I will review my top three tasks.',
    );
  });

  it('parses the action-first form with a whenever clause', () => {
    const result = parseImplementationIntention('Read one page whenever I am on the train.');

    assert.equal(result.isValid, true);
    assert.equal(result.action, 'read one page');
    assert.equal(result.cue, 'I am on the train');
    assert.equal(result.cueCategory, 'location');
    assert.equal(result.normalizedStatement, 'If I am on the train, then I will read one page.');
  });

  it('parses an if-clause without a comma before then', () => {
    const result = parseImplementationIntention(
      'If I feel distracted then I will close Slack for 25 minutes.',
    );

    assert.equal(result.isValid, true);
    assert.equal(result.cue, 'I feel distracted');
    assert.equal(result.action, 'close Slack for 25 minutes');
    assert.equal(result.cueCategory, 'emotional_state');
  });

  it('keeps a cue that is anchored in a time of day plus a place', () => {
    const result = parseImplementationIntention(
      'When I sit at my desk in the morning, I will open the deep-work timer.',
    );

    assert.equal(result.isValid, true);
    assert.equal(result.cueCategory, 'time');
    assert.equal(result.action, 'open the deep-work timer');
  });

  it('flags a vague intention with a low clarity score instead of rejecting the shape', () => {
    const result = parseImplementationIntention('If sometime soon, then I will try to do better.');

    assert.equal(result.isValid, true);
    assert.equal(result.cueCategory, 'unspecified');
    assert.equal(result.clarityScore, 34);
    assert.ok(result.clarityScore < 60);

    const { suggestions } = validateIntentionClarity('sometime soon', 'try to do better');
    assert.ok(suggestions.some((suggestion) => suggestion.includes('vague')));
  });

  it('normalizes messy whitespace and punctuation before parsing', () => {
    const result = parseImplementationIntention(
      '  if   it is 7:00 AM ,  then  i will  write 500 words. ',
    );

    assert.equal(result.isValid, true);
    assert.equal(result.cue, 'it is 7:00 AM');
    assert.equal(result.action, 'write 500 words');
    assert.equal(result.normalizedStatement, 'If it is 7:00 AM, then I will write 500 words.');
  });

  it('accepts an object input carrying rawText', () => {
    const result = parseImplementationIntention({
      rawText: 'If I feel distracted, then I will close Slack for 25 minutes.',
    });

    assert.equal(result.isValid, true);
    assert.equal(result.cueCategory, 'emotional_state');
  });

  it('rejects input without an if-then shape', () => {
    const result = parseImplementationIntention('just do better');

    assert.equal(result.isValid, false);
    assert.equal(result.clarityScore, 0);
    assert.match(result.validationErrors[0], /No If-Then structure/);
  });

  it('rejects empty and non-string input without throwing', () => {
    const empty = parseImplementationIntention('   ');
    assert.equal(empty.isValid, false);
    assert.match(empty.validationErrors[0], /non-empty string/);

    const invalid = parseImplementationIntention(null as unknown as string);
    assert.equal(invalid.isValid, false);
    assert.equal(invalid.normalizedStatement, '');
  });

  it('rejects whitespace-only input that has no task error surface', () => {
    const result = parseImplementationIntention('');

    assert.equal(result.isValid, false);
    assert.equal(result.cue, '');
    assert.equal(result.action, '');
  });
});

describe('validateIntentionClarity', () => {
  it('gives a specific cue and action a perfect score', () => {
    const result = validateIntentionClarity('at 7 AM', 'write 500 words', 'time');

    assert.equal(result.clarityScore, 100);
    assert.equal(result.suggestions.length, 1);
    assert.ok(result.suggestions[0].includes('specific'));
  });

  it('returns zero with a suggestion when a side is missing', () => {
    assert.deepEqual(validateIntentionClarity('', ''), {
      clarityScore: 0,
      suggestions: ['Both a cue ("if X") and an action ("then I will Y") are required.'],
    });

    assert.equal(validateIntentionClarity('after lunch', '', 'preceding_event').clarityScore, 0);
  });

  it('penalizes one-word cues and actions', () => {
    const result = validateIntentionClarity('gym', 'go lift', 'location');

    assert.equal(result.clarityScore, 70);
    assert.equal(result.suggestions.length, 2);
  });

  it('penalizes unspecified cues more than specific ones', () => {
    const unspecified = validateIntentionClarity('after the meeting', 'send the recap');
    const specific = validateIntentionClarity('after the meeting', 'send the recap', 'preceding_event');

    assert.ok(unspecified.clarityScore < specific.clarityScore);
    assert.equal(specific.clarityScore - unspecified.clarityScore, 30);
  });

  it('clamps the score between 0 and 100', () => {
    const result = validateIntentionClarity('it', 'it');

    assert.ok(result.clarityScore >= 0);
    assert.ok(result.clarityScore <= 100);
    assert.equal(result.clarityScore, 20);
  });
});
