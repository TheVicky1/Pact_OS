
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DisjointSet } from '../src/lib/data/union-find';

describe('DisjointSet', () => {
  it('creates independent sets', () => {
    const ds = new DisjointSet<string>();

    ds.makeSet('A');
    ds.makeSet('B');

    assert.equal(ds.find('A'), 'A');
    assert.equal(ds.find('B'), 'B');
    assert.equal(ds.connected('A', 'B'), false);
  });

  it('merges two sets using union', () => {
    const ds = new DisjointSet<string>();

    ds.makeSet('A');
    ds.makeSet('B');

    assert.equal(ds.union('A', 'B'), true);
    assert.equal(ds.connected('A', 'B'), true);
    assert.equal(ds.union('A', 'B'), false);
  });

  it('supports transitive connections', () => {
    const ds = new DisjointSet<number>();

    [1, 2, 3, 4].forEach((n) => ds.makeSet(n));

    ds.union(1, 2);
    ds.union(2, 3);

    assert.equal(ds.connected(1, 3), true);
    assert.equal(ds.connected(1, 4), false);
  });

  it('returns all components', () => {
    const ds = new DisjointSet<string>();

    ['A', 'B', 'C', 'D'].forEach((x) => ds.makeSet(x));

    ds.union('A', 'B');
    ds.union('C', 'D');

    assert.deepEqual(ds.getComponents(), [
      ['A', 'B'],
      ['C', 'D']
    ]);
  });

  it('does not create duplicate sets', () => {
    const ds = new DisjointSet<string>();

    ds.makeSet('A');
    ds.makeSet('A');

    assert.deepEqual(ds.getComponents(), [['A']]);
  });

  it('throws RangeError for unknown elements', () => {
    const ds = new DisjointSet<string>();

    ds.makeSet('A');

    assert.throws(() => ds.find('X'), RangeError);
    assert.throws(() => ds.union('A', 'X'), RangeError);
    assert.throws(() => ds.connected('A', 'X'), RangeError);
  });

  it('supports object elements', () => {
    const ds = new DisjointSet<{ id: number }>();

    const a = { id: 1 };
    const b = { id: 2 };

    ds.makeSet(a);
    ds.makeSet(b);
    ds.union(a, b);

    assert.equal(ds.connected(a, b), true);
  });

  it('handles NaN elements correctly', () => {
    const ds = new DisjointSet<number>();

    ds.makeSet(Number.NaN);

    assert.equal(Number.isNaN(ds.find(Number.NaN)), true);
    assert.equal(ds.union(Number.NaN, Number.NaN), false);
    assert.equal(ds.connected(Number.NaN, Number.NaN), true);
  });

  it('returns an empty array when there are no elements', () => {
    const ds = new DisjointSet<string>();

    assert.deepEqual(ds.getComponents(), []);
  });
});
