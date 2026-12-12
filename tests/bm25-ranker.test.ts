import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rankDocumentsBm25, type SearchableDocument } from '../src/lib/search/bm25-ranker';

function docs(...items: SearchableDocument[]): SearchableDocument[] {
  return items;
}

describe('rankDocumentsBm25', () => {
  describe('basic ranking', () => {
    it('ranks title matches above body matches', () => {
      const corpus = docs(
        { id: 'body-hit', title: 'Gardening notes', body: 'Today I planted basil and tomatoes.' },
        { id: 'title-hit', title: 'Basil harvest plan', body: 'Water and trim the plants.' },
      );
      const result = rankDocumentsBm25('basil', corpus);
      assert.equal(result[0].id, 'title-hit');
      assert.ok(result[0].score > 0);
      assert.deepEqual(result[0].matchedTerms, ['basil']);
    });

    it('returns empty array for empty query', () => {
      const corpus = docs({ id: 'a', title: 'Basil harvest plan' });
      assert.deepEqual(rankDocumentsBm25('   ', corpus), []);
      assert.deepEqual(rankDocumentsBm25('', corpus), []);
    });

    it('returns empty array for empty corpus', () => {
      assert.deepEqual(rankDocumentsBm25('basil', []), []);
    });

    it('filters out documents with score 0', () => {
      const corpus = docs(
        { id: 'match', title: 'Basil harvest plan' },
        { id: 'no-match', title: 'Garage cleanup' },
      );
      const result = rankDocumentsBm25('basil', corpus);
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 'match');
    });
  });

  describe('IDF rarity weighting', () => {
    it('ranks a rare term above a common term', () => {
      const corpus = docs(
        { id: 'common', title: 'Weekly basil watering' },
        { id: 'rare', title: 'Weekly basil hydroponics adjustment' },
        { id: 'filler', title: 'Weekly basil pruning' },
      );
      const rare = rankDocumentsBm25('hydroponics basil', corpus)[0];
      assert.equal(rare.id, 'rare');
    });
  });

  describe('limit truncation', () => {
    it('honours a numeric limit', () => {
      const corpus = docs(
        { id: 'a', title: 'Basil one' },
        { id: 'b', title: 'Basil two' },
        { id: 'c', title: 'Basil three' },
      );
      const result = rankDocumentsBm25('basil', corpus, { limit: 2 });
      assert.equal(result.length, 2);
    });

    it('keeps deterministic tie-breaking by original order', () => {
      const corpus = docs(
        { id: 'first', title: 'Basil notes' },
        { id: 'second', title: 'Basil notes' },
        { id: 'third', title: 'Basil notes' },
      );
      const result = rankDocumentsBm25('basil', corpus);
      assert.deepEqual(result.map((h) => h.id), ['first', 'second', 'third']);
    });
  });

  describe('tokenization and matched terms', () => {
    it('matches only some query terms and reports them', () => {
      const corpus = docs({ id: 'partial', title: 'Basil harvest plan' });
      const result = rankDocumentsBm25('basil hydroponics', corpus);
      assert.equal(result.length, 1);
      assert.deepEqual(result[0].matchedTerms, ['basil']);
    });

    it('deduplicates query terms', () => {
      const corpus = docs({ id: 'a', title: 'Basil harvest plan' });
      const result = rankDocumentsBm25('basil basil basil', corpus);
      assert.equal(result.length, 1);
      assert.deepEqual(result[0].matchedTerms, ['basil']);
    });
  });

  describe('validation', () => {
    const corpus = docs({ id: 'a', title: 'Basil harvest plan' });

    it('rejects k1 <= 0 or non-finite', () => {
      assert.throws(() => rankDocumentsBm25('basil', corpus, { k1: 0 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { k1: -1 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { k1: Number.NaN }), RangeError);
    });

    it('rejects b outside [0, 1]', () => {
      assert.throws(() => rankDocumentsBm25('basil', corpus, { b: -0.1 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { b: 1.1 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { b: Number.NaN }), RangeError);
    });

    it('rejects titleWeight <= 0 or non-finite', () => {
      assert.throws(() => rankDocumentsBm25('basil', corpus, { titleWeight: 0 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { titleWeight: -2 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { titleWeight: Number.POSITIVE_INFINITY }), RangeError);
    });

    it('rejects limit < 1 or non-integer', () => {
      assert.throws(() => rankDocumentsBm25('basil', corpus, { limit: 0 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { limit: 1.5 }), RangeError);
      assert.throws(() => rankDocumentsBm25('basil', corpus, { limit: -3 }), RangeError);
    });
  });
});
