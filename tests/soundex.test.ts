import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeSoundexCode, arePhoneticallySimilar } from '../src/lib/text/soundex';

describe('computeSoundexCode (#607)', () => {
  it('encodes the issue examples', () => {
    assert.strictEqual(computeSoundexCode('Robert'), 'R163');
    assert.strictEqual(computeSoundexCode('Rupert'), 'R163');
    assert.strictEqual(computeSoundexCode('Smith'), 'S530');
    assert.strictEqual(computeSoundexCode('Smyth'), 'S530');
    assert.strictEqual(computeSoundexCode('Tymczak'), 'T522');
    assert.strictEqual(computeSoundexCode('Jackson'), 'J250');
  });

  it('does not let H or W separate letters with the same code', () => {
    assert.strictEqual(computeSoundexCode('Ashcraft'), 'A261');
  });

  it('skips a letter coded the same as the first letter', () => {
    assert.strictEqual(computeSoundexCode('Pfister'), 'P236');
  });

  it('codes repeated digits again after a vowel', () => {
    assert.strictEqual(computeSoundexCode('Honeyman'), 'H555');
    assert.strictEqual(computeSoundexCode('Gutierrez'), 'G362');
  });

  it('pads short codes and truncates long ones to 4 characters', () => {
    assert.strictEqual(computeSoundexCode('Lee'), 'L000');
    assert.strictEqual(computeSoundexCode('A'), 'A000');
    assert.strictEqual(computeSoundexCode('Washington'), 'W252');
  });

  it('is case-insensitive', () => {
    assert.strictEqual(computeSoundexCode('robert'), 'R163');
    assert.strictEqual(computeSoundexCode('rObErT'), 'R163');
  });

  it('ignores non-letters and strips accents', () => {
    assert.strictEqual(computeSoundexCode("O'Brien"), 'O165');
    assert.strictEqual(computeSoundexCode('  Smith-42 '), 'S530');
    assert.strictEqual(computeSoundexCode('Müller'), 'M460');
  });

  it('returns an empty string when there are no letters', () => {
    assert.strictEqual(computeSoundexCode(''), '');
    assert.strictEqual(computeSoundexCode('   '), '');
    assert.strictEqual(computeSoundexCode('123 !?'), '');
  });
});

describe('arePhoneticallySimilar (#607)', () => {
  it('returns true for words with the same code', () => {
    assert.strictEqual(arePhoneticallySimilar('Robert', 'Rupert'), true);
    assert.strictEqual(arePhoneticallySimilar('Smith', 'smyth'), true);
  });

  it('returns false for words with different codes', () => {
    assert.strictEqual(arePhoneticallySimilar('Robert', 'Smith'), false);
  });

  it('returns false for empty or whitespace-only input', () => {
    assert.strictEqual(arePhoneticallySimilar('', ''), false);
    assert.strictEqual(arePhoneticallySimilar('   ', '   '), false);
    assert.strictEqual(arePhoneticallySimilar('Robert', ''), false);
    assert.strictEqual(arePhoneticallySimilar('', 'Robert'), false);
  });
});
