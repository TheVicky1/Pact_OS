import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripDiacritics,
  normalizeForSearch,
  matchesAccentInsensitive,
} from '../src/lib/text/diacritics-normalizer.js';

describe('diacritics-normalizer', () => {
  it('strips combining diacritics and maps non-decomposing Latin characters', () => {
    assert.equal(stripDiacritics('Café'), 'Cafe');
    assert.equal(stripDiacritics('résumé'), 'resume');
    assert.equal(stripDiacritics('naïve'), 'naive');
    assert.equal(stripDiacritics('Søren Østergaard'), 'Soren Ostergaard');
    assert.equal(stripDiacritics('Straße'), 'Strasse');
    assert.equal(stripDiacritics('Æther æon'), 'AEther aeon');
    assert.equal(stripDiacritics('Łódź'), 'Lodz');
  });

  it('normalizes whitespace and casing for search', () => {
    assert.equal(normalizeForSearch('  Café   du   Monde  '), 'cafe du monde');
    assert.equal(normalizeForSearch('\t\n '), '');
  });

  it('matches accent-insensitively', () => {
    assert.equal(matchesAccentInsensitive('Café Crème', 'cafe'), true);
    assert.equal(matchesAccentInsensitive('Crème Brûlée', 'CREME BRULEE'), true);
    assert.equal(matchesAccentInsensitive('Anything', '   '), true);
    assert.equal(matchesAccentInsensitive('Café', 'tea'), false);
  });

  it('throws TypeError on non-string inputs', () => {
    // @ts-expect-error testing runtime validation
    assert.throws(() => stripDiacritics(123), TypeError);
    // @ts-expect-error testing runtime validation
    assert.throws(() => normalizeForSearch(null), TypeError);
    // @ts-expect-error testing runtime validation
    assert.throws(() => matchesAccentInsensitive('abc', 42), TypeError);
    // @ts-expect-error testing runtime validation
    assert.throws(() => matchesAccentInsensitive(undefined, 'a'), TypeError);
  });
});
