import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrontmatter, serializeFrontmatter } from '../src/lib/text/frontmatter';

describe('frontmatter parse/serialize', () => {
  describe('parseFrontmatter - validation', () => {
    it('throws TypeError when markdown is not a string', () => {
      assert.throws(() => parseFrontmatter(null as unknown as string), {
        name: 'TypeError',
        message: 'markdown must be a string',
      });
      assert.throws(() => parseFrontmatter(123 as unknown as string), TypeError);
      assert.throws(() => parseFrontmatter(undefined as unknown as string), TypeError);
      assert.throws(() => parseFrontmatter({} as unknown as string), TypeError);
    });
  });

  describe('parseFrontmatter - no frontmatter', () => {
    it('returns empty data and original content when no opening delimiter', () => {
      const md = '# Title\n\nHello world';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result, { data: {}, content: md });
    });

    it('returns empty data when opening delimiter is not on line 1', () => {
      const md = '\n---\ntitle: Hi\n---\nBody';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result, { data: {}, content: md });
    });

    it('returns empty data when closing delimiter is missing', () => {
      const md = '---\ntitle: Hi\nBody without close';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result, { data: {}, content: md });
    });

    it('returns empty data for empty string', () => {
      const result = parseFrontmatter('');
      assert.deepStrictEqual(result, { data: {}, content: '' });
    });
  });

  describe('parseFrontmatter - basic parsing', () => {
    it('parses string, number, and boolean scalars', () => {
      const md = '---\ntitle: Hello\ncount: 42\npi: 3.14\ndone: true\ndraft: false\n---\n# Content';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, {
        title: 'Hello',
        count: 42,
        pi: 3.14,
        done: true,
        draft: false,
      });
      assert.strictEqual(result.content, '# Content');
    });

    it('supports CRLF line endings', () => {
      const md = '---\r\ntitle: Hello\r\ncount: 7\r\n---\r\nBody';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'Hello', count: 7 });
      assert.strictEqual(result.content, 'Body');
    });

    it('handles quoted strings', () => {
      const md = '---\ntitle: "Hello: world"\nname: \'Jane Doe\'\n---\n';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, {
        title: 'Hello: world',
        name: 'Jane Doe',
      });
      assert.strictEqual(result.content, '');
    });

    it('ignores blank lines and # comments inside frontmatter', () => {
      const md = '---\n# this is a comment\n\ntitle: Test\n  \n# another\npublished: true\n---\nBody';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'Test', published: true });
      assert.strictEqual(result.content, 'Body');
    });

    it('parses frontmatter with no content after closing delimiter', () => {
      const md = '---\ntitle: Only\n---';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'Only' });
      assert.strictEqual(result.content, '');
    });

    it('preserves content after closing delimiter including leading newlines', () => {
      const md = '---\ntitle: T\n---\n\n# Heading\n';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'T' });
      assert.strictEqual(result.content, '\n# Heading\n');
    });

    it('handles values containing colons', () => {
      const md = '---\nurl: https://example.com:8080/path\ntime: 10:30\n---\nX';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, {
        url: 'https://example.com:8080/path',
        time: '10:30',
      });
      assert.strictEqual(result.content, 'X');
    });

    it('treats unknown scalar formats as strings', () => {
      const md = '---\nname: Jane Doe\nversion: 1.2.3\n---\n';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, {
        name: 'Jane Doe',
        version: '1.2.3',
      });
    });

    it('ignores lines without a key-value separator', () => {
      const md = '---\ntitle: Ok\nnot a pair\n: missing\n---\nC';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'Ok' });
      assert.strictEqual(result.content, 'C');
    });

    it('ignores entries with empty value after colon', () => {
      const md = '---\ntitle: Ok\nempty:\n---\nC';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { title: 'Ok' });
    });

    it('parses exponent-notation numbers as finite numbers', () => {
      const md = '---\nbig: 1e+21\nsmall: 1e-7\nplain: 1e3\n---\n';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { big: 1e21, small: 1e-7, plain: 1000 });
    });

    it('decodes double-quoted escapes in a single left-to-right pass', () => {
      // YAML text "a\\nb" is a backslash + "n", not a backslash + newline.
      const md = '---\nk: "a\\\\nb"\npath: "\\\\path\\\\to: x"\n---\nC';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { k: 'a\\nb', path: '\\path\\to: x' });
    });

    it("decodes doubled single quotes in single-quoted strings", () => {
      const md = "---\nname: 'it''s'\n---\nC";
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { name: "it's" });
    });

    it('stores __proto__ as an own data property', () => {
      const result = parseFrontmatter('---\n__proto__: x\nsafe: 1\n---\n');
      assert.strictEqual(Object.getPrototypeOf(result.data), Object.prototype);
      const descriptor = Object.getOwnPropertyDescriptor(result.data, '__proto__');
      assert.ok(descriptor?.enumerable);
      assert.strictEqual(descriptor?.value, 'x');
      assert.strictEqual(result.data.safe, 1);
    });

    it('rejects long digit runs without quadratic backtracking', () => {
      const value = `${'1'.repeat(100_000)}x`;
      const start = Date.now();
      const result = parseFrontmatter(`---\nvalue: ${value}\n---\n`);
      const elapsed = Date.now() - start;
      assert.strictEqual(result.data.value, value);
      assert.ok(elapsed < 1500, `numeric detection took ${elapsed}ms`);
    });

    it('parses negative and decimal numbers as finite numbers', () => {
      const md = '---\nneg: -5\ndec: 0.25\nlead: .5\ntrail: 5.\n---\n';
      const result = parseFrontmatter(md);
      assert.deepStrictEqual(result.data, { neg: -5, dec: 0.25, lead: 0.5, trail: 5 });
    });
  });

  describe('serializeFrontmatter - validation', () => {
    it('throws TypeError when data is not a plain object', () => {
      assert.throws(
        () => serializeFrontmatter(null as unknown as Record<string, string>, 'x'),
        { name: 'TypeError', message: 'data must be a plain object' }
      );
      assert.throws(
        () => serializeFrontmatter([] as unknown as Record<string, string>, 'x'),
        TypeError
      );
      assert.throws(
        () => serializeFrontmatter('nope' as unknown as Record<string, string>, 'x'),
        TypeError
      );
      assert.throws(
        () => serializeFrontmatter(new Date() as unknown as Record<string, string>, 'x'),
        TypeError
      );
    });

    it('throws TypeError when content is not a string', () => {
      assert.throws(
        () => serializeFrontmatter({}, 42 as unknown as string),
        { name: 'TypeError', message: 'content must be a string' }
      );
      assert.throws(
        () => serializeFrontmatter({}, null as unknown as string),
        TypeError
      );
    });

    it('throws TypeError for invalid value types', () => {
      assert.throws(
        () =>
          serializeFrontmatter(
            { bad: { nested: true } as unknown as string },
            ''
          ),
        TypeError
      );
      assert.throws(
        () => serializeFrontmatter({ bad: NaN as unknown as number }, ''),
        TypeError
      );
      assert.throws(
        () => serializeFrontmatter({ bad: Infinity as unknown as number }, ''),
        TypeError
      );
      assert.throws(
        () => serializeFrontmatter({ bad: undefined as unknown as string }, ''),
        TypeError
      );
    });

    it('throws TypeError for empty-string keys', () => {
      assert.throws(() => serializeFrontmatter({ '': 'x' }, ''), TypeError);
      assert.throws(() => serializeFrontmatter({ '   ': 'x' }, ''), TypeError);
    });

    it('throws TypeError for keys that cannot round-trip', () => {
      assert.throws(() => serializeFrontmatter({ 'a:b': 'v' }, ''), TypeError);
      assert.throws(() => serializeFrontmatter({ '#k': 'v' }, ''), TypeError);
      assert.throws(() => serializeFrontmatter({ ' k ': 'v' }, ''), TypeError);
      assert.throws(() => serializeFrontmatter({ 'a\nb': 'v' }, ''), TypeError);
    });
  });

  describe('serializeFrontmatter - serialization', () => {
    it('serializes data and content with deterministic key order', () => {
      const out = serializeFrontmatter(
        { title: 'Hello', count: 42, done: true },
        '# Body\n'
      );
      assert.strictEqual(
        out,
        '---\ntitle: Hello\ncount: 42\ndone: true\n---\n# Body\n'
      );
    });

    it('serializes empty data as an empty frontmatter block', () => {
      const out = serializeFrontmatter({}, 'Content only');
      assert.strictEqual(out, '---\n---\nContent only');
    });

    it('quotes strings that need quoting', () => {
      const out = serializeFrontmatter(
        {
          empty: '',
          spaced: '  padded  ',
          boolLike: 'true',
          numLike: '42',
          colon: 'a:b',
          hash: 'a # b',
          dash: '-starts',
        },
        ''
      );
      const parsed = parseFrontmatter(out);
      assert.deepStrictEqual(parsed.data, {
        empty: '',
        spaced: '  padded  ',
        boolLike: 'true',
        numLike: '42',
        colon: 'a:b',
        hash: 'a # b',
        dash: '-starts',
      });
    });

    it('emits the entries captured during validation', () => {
      let reads = 0;
      const data = Object.defineProperty({}, 'n', {
        enumerable: true,
        get() {
          reads += 1;
          return reads === 1 ? 1 : Infinity;
        },
      }) as Record<string, number>;
      assert.strictEqual(serializeFrontmatter(data, ''), '---\nn: 1\n---\n');
    });

    it('serializes numeric and boolean values', () => {
      const out = serializeFrontmatter({ n: 3.5, t: true, f: false }, 'x');
      assert.strictEqual(out, '---\nn: 3.5\nt: true\nf: false\n---\nx');
    });
  });

  describe('round-trip', () => {
    it('round-trips a typical document', () => {
      const input = {
        title: 'Runbook',
        version: 2,
        active: true,
        owner: 'pact-os',
      };
      const content = '# Runbook\n\nDo the thing.\n';
      const serialized = serializeFrontmatter(input, content);
      const parsed = parseFrontmatter(serialized);
      assert.deepStrictEqual(parsed.data, input);
      assert.strictEqual(parsed.content, content);
    });

    it('round-trips backslash escapes and exponent numbers', () => {
      const input = {
        literal: 'a\\nb:c',
        tabbed: 'a\\tb:c',
        big: 1e21,
        small: 1e-7,
        expLike: '1e3',
      };
      const parsed = parseFrontmatter(serializeFrontmatter(input, 'Body'));
      assert.deepStrictEqual(parsed.data, input);
      assert.strictEqual(parsed.content, 'Body');
    });

    it('round-trips values containing quotes and newlines', () => {
      const input = {
        quote: 'He said "hi"',
        line: 'a\nb',
      };
      const content = 'Body';
      const serialized = serializeFrontmatter(input, content);
      const parsed = parseFrontmatter(serialized);
      assert.deepStrictEqual(parsed.data, input);
      assert.strictEqual(parsed.content, content);
    });
  });
});
