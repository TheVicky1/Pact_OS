import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitWords,
  toCamelCase,
  toPascalCase,
  toSnakeCase,
  toKebabCase,
} from '../src/lib/text/case-converter';

test('splitWords handles delimiters and acronym boundaries', () => {
  assert.deepEqual(splitWords('userIDToken'), ['user', 'id', 'token']);
  assert.deepEqual(splitWords('hello_world-app'), ['hello', 'world', 'app']);
  assert.deepEqual(splitWords('XMLHttpRequest'), ['xml', 'http', 'request']);
  assert.deepEqual(splitWords('  API__KEY -- v2Beta '), ['api', 'key', 'v2', 'beta']);
  assert.deepEqual(splitWords('caféÉclair'), ['café', 'éclair']);
});

test('converters produce each case', () => {
  assert.equal(toCamelCase('API_KEY'), 'apiKey');
  assert.equal(toPascalCase('hello world'), 'HelloWorld');
  assert.equal(toSnakeCase('userIDToken'), 'user_id_token');
  assert.equal(toKebabCase('XMLHttpRequest'), 'xml-http-request');
  assert.equal(toSnakeCase(toCamelCase('user_id_token')), 'user_id_token');
});

test('empty and separator-only input', () => {
  for (const input of ['', ' _-- ']) {
    assert.deepEqual(splitWords(input), []);
    assert.equal(toCamelCase(input), '');
    assert.equal(toKebabCase(input), '');
  }
});

test('non-string input throws TypeError', () => {
  assert.throws(() => splitWords(42 as unknown as string), TypeError);
  assert.throws(() => toSnakeCase(null as unknown as string), TypeError);
});
