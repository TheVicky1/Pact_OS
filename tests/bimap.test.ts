import test from 'node:test';
import assert from 'node:assert/strict';
import { BiMap } from '../src/lib/data/bimap';

test('setting a pair replaces both conflicting mappings', () => {
  const map = new BiMap<string, number>();
  assert.equal(map.set('a', 1), map);
  map.set('b', 2).set('a', 2);
  assert.equal(map.size, 1);
  assert.equal(map.getByKey('a'), 2);
  assert.equal(map.getByValue(2), 'a');
  assert.equal(map.hasKey('b'), false);
  assert.equal(map.hasValue(1), false);
  assert.deepEqual([...map.entries()], [['a', 2]]);
});

test('both deletion paths handle undefined keys and values', () => {
  const map = new BiMap<string | undefined, number | undefined>();
  map.set(undefined, 0).set('', undefined);
  assert.equal(map.deleteByKey(''), true);
  assert.equal(map.deleteByKey(''), false);
  assert.equal(map.hasValue(undefined), false);
  assert.equal(map.deleteByValue(0), true);
  assert.equal(map.deleteByValue(0), false);
  assert.equal(map.hasKey(undefined), false);
  assert.equal(map.size, 0);
});

test('clear drops both indexes and supports reuse', () => {
  const key = {};
  const map = new BiMap<object, string>().set(key, 'id');
  map.clear();
  assert.equal(map.getByKey(key), undefined);
  assert.equal(map.getByValue('id'), undefined);
  assert.equal(map.set(key, 'id').getByValue('id'), key);
});
