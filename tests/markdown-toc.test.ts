import assert from 'node:assert/strict';
import test from 'node:test';

import { extractMarkdownToc } from '../src/lib/ui/markdown-toc';

test('extracts Markdown headings from levels 1 to 6', () => {
  const markdown = [
    '# Heading 1',
    '## Heading 2',
    '### Heading 3',
    '#### Heading 4',
    '##### Heading 5',
    '###### Heading 6',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ level, text }) => ({ level, text })),
    [
      { level: 1, text: 'Heading 1' },
      { level: 2, text: 'Heading 2' },
      { level: 3, text: 'Heading 3' },
      { level: 4, text: 'Heading 4' },
      { level: 5, text: 'Heading 5' },
      { level: 6, text: 'Heading 6' },
    ]
  );
});

test('generates GitHub-style slugs', () => {
  const cases: Array<[heading: string, slug: string]> = [
    ['# Hello World!', 'hello-world'],
    ['# Información sobre Japón 日本語', 'información-sobre-japón-日本語'],
    ['# Hello <em>World</em>', 'hello-world'],
    ['# _italics_', 'italics'],
    ['# *italics*', 'italics'],
    ['# __Overview__', 'overview'],
    ['# ___foo__', '_foo'],
    ['# __foo_', '_foo'],
    ['# _foo_bar', '_foo_bar'],
    ['# Visit <https://example.com>', 'visit-httpsexamplecom'],
    ['# Compare a < b > c', 'compare-a--b--c'],
    ['# a < b <em>World</em>', 'a--b-world'],
    ['# [Linked text](https://example.com)', 'linked-text'],
    ['# `inline code`', 'inline-code'],
    ['# `__init__`', '__init__'],
    ['# `<div>`', 'div'],
    ['# `[link](url)`', 'linkurl'],
    ['# `![alt](url)`', 'alturl'],
    ['# foo_bar', 'foo_bar'],
    ['# Foo  Bar', 'foo--bar'],
    ['# 😄 emoji', '-emoji'],
  ];

  for (const [heading, slug] of cases) {
    assert.strictEqual(extractMarkdownToc(heading)[0].slug, slug, heading);
  }
});

test('handles inline Markdown edge cases', async (t) => {
  const cases: Array<[heading: string, slug: string]> = [
    ['# __a _b__', '_a-b'],
    ['# __a !_?b__ c_', 'a-_b-c_'],
    ['# __a!___?b_', 'ab'],
    ['# ``_foo_``', '_foo_'],
    ['# <span title="a<b">Hello</span>', 'hello'],
    ['# <span title="a > b">Hello</span>', 'hello'],
  ];

  for (const [heading, slug] of cases) {
    await t.test(heading, () => {
      assert.strictEqual(extractMarkdownToc(heading)[0].slug, slug);
    });
  }
});

test('preserves unmatched underscores in a long heading', () => {
  const title = ' _a'.repeat(8000).trim();
  const heading = `# ${title}`;
  const expectedSlug = title.replace(/ /g, '-');

  assert.strictEqual(extractMarkdownToc(heading)[0].slug, expectedSlug);
});

test('generates unique slugs for duplicate headings', () => {
  const markdown = [
    '# Introduction',
    '## Introduction',
    '### Introduction',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ slug }) => slug),
    ['introduction', 'introduction-1', 'introduction-2']
  );
});

test('avoids collisions between generated and explicit suffixed slugs', () => {
  const markdown = [
    '# Introduction',
    '# Introduction',
    '# Introduction-1',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ slug }) => slug),
    ['introduction', 'introduction-1', 'introduction-1-1']
  );
});

test('removes closing hashes but keeps a # that belongs to the title', () => {
  const markdown = [
    '# Title #',
    '## Title ##  ',
    '# C#',
    '# C# #',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ text }) => text),
    ['Title', 'Title', 'C#', 'C#']
  );
});

test('ignores lines that are not ATX headings or have empty text', () => {
  const markdown = [
    '#hashtag',
    '####### Seven',
    '    # Indented code',
    '#',
    '# #',
  ].join('\n');

  assert.deepStrictEqual(extractMarkdownToc(markdown), []);
});

test('ignores headings inside backtick code fences', () => {
  const markdown = [
    '# Visible heading',
    '```typescript',
    '# Hidden heading',
    '```',
    '## Another visible heading',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ text }) => text),
    ['Visible heading', 'Another visible heading']
  );
});

test('ignores headings inside tilde code fences', () => {
  const markdown = [
    '# Visible heading',
    '~~~typescript',
    '# Hidden heading',
    '~~~',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ text }) => text),
    ['Visible heading']
  );
});

test('requires closing fence to match character and minimum length', () => {
  const markdown = [
    '````markdown',
    '```',
    '# Still inside fence',
    '~~~',
    '# Also inside fence',
    '````',
    '# Outside fence',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ text }) => text),
    ['Outside fence']
  );
});

test('does not treat leading tabs as indentation', () => {
  const markdown = [
    '\t# Not a heading',
    '# \tTabbed title',
    '\t```',
    '# Not hidden',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ text }) => text),
    ['Tabbed title', 'Not hidden']
  );
});

test('keeps text with unmatched HTML-like markers in the slug', () => {
  const heading = `# ${'<'.repeat(2000)}`;
  const result = extractMarkdownToc(heading);

  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].slug, '');
});

test('scans repeated invalid angle brackets without rescanning the suffix', () => {
  const heading = `# ${'<'.repeat(8000)}>`;
  const result = extractMarkdownToc(heading);

  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].slug, '');
});

test('validates long tag candidates without backtracking', () => {
  const spaces = ' '.repeat(8000);
  const heading = `# <a${spaces}<em>World</em>`;
  const result = extractMarkdownToc(heading);

  assert.strictEqual(result[0].slug, `a${'-'.repeat(spaces.length)}world`);
});

test('preserves suffix progress across multiple duplicate headings', () => {
  const markdown = [
    '# Introduction',
    '# Introduction',
    '# Introduction',
    '# Introduction',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ slug }) => slug),
    ['introduction', 'introduction-1', 'introduction-2', 'introduction-3']
  );
});

test('records the correct line numbers', () => {
  const markdown = [
    'Some introductory text.',
    '',
    '# First heading',
    'Some content.',
    '## Second heading',
  ].join('\n');

  const result = extractMarkdownToc(markdown);

  assert.deepStrictEqual(
    result.map(({ line }) => line),
    [3, 5]
  );
});

test('returns an empty array when there are no headings', () => {
  const result = extractMarkdownToc('Just some ordinary text.');

  assert.deepStrictEqual(result, []);
});