import test from 'node:test';
import assert from 'node:assert/strict';
import { MinHeap, type Comparator } from '../src/lib/data/min-heap';

const ascending: Comparator<number> = (a, b) => a - b;

function heapOf(values: number[], comparator = ascending): MinHeap<number> {
  const heap = new MinHeap<number>(comparator);
  values.forEach((value) => heap.push(value));
  return heap;
}

function drain<T>(heap: MinHeap<T>): T[] {
  const out: T[] = [];
  while (!heap.isEmpty()) {
    out.push(heap.peek() as T);
    heap.pop();
  }
  return out;
}

// Deterministic pseudo-random integers, so failures are reproducible.
function randomInts(count: number, seed = 1): number[] {
  let state = seed;
  return Array.from({ length: count }, () => {
    state = (state * 48271) % 2147483647;
    return (state % 2001) - 1000;
  });
}

test('accepts a valid comparator', () => {
  assert.doesNotThrow(() => new MinHeap<number>(ascending));
});

test('throws TypeError for an invalid comparator', () => {
  for (const invalid of [undefined, null, 1, 'x', {}]) {
    assert.throws(() => new MinHeap(invalid as unknown as Comparator<number>), TypeError);
  }
});

test('a new heap has size zero', () => {
  assert.equal(heapOf([]).size, 0);
});

test('a new heap reports isEmpty', () => {
  assert.equal(heapOf([]).isEmpty(), true);
});

test('peek on an empty heap returns undefined', () => {
  assert.equal(heapOf([]).peek(), undefined);
});

test('pop on an empty heap returns undefined and keeps size zero', () => {
  const heap = heapOf([]);
  assert.equal(heap.pop(), undefined);
  assert.equal(heap.size, 0);
});

test('holds a single element', () => {
  const heap = heapOf([7]);
  assert.equal(heap.size, 1);
  assert.equal(heap.isEmpty(), false);
  assert.equal(heap.peek(), 7);
  assert.equal(heap.pop(), 7);
  assert.equal(heap.isEmpty(), true);
});

test('tracks the minimum across multiple insertions', () => {
  const heap = heapOf([]);
  const minimums = [30, 10, 20, 5].map((value) => {
    heap.push(value);
    return heap.peek();
  });
  assert.deepEqual(minimums, [30, 10, 10, 5]);
  assert.equal(heap.size, 4);
});

test('pops in ascending order', () => {
  assert.deepEqual(drain(heapOf([5, 3, 9, 1, 7, 2])), [1, 2, 3, 5, 7, 9]);
});

test('keeps duplicate values', () => {
  assert.deepEqual(drain(heapOf([4, 1, 4, 1, 4])), [1, 1, 4, 4, 4]);
});

test('orders negative numbers', () => {
  assert.deepEqual(drain(heapOf([-1, -10, 5, -3])), [-10, -3, -1, 5]);
});

test('treats zero as a normal value', () => {
  const heap = heapOf([0]);
  assert.equal(heap.peek(), 0);
  heap.push(1);
  heap.push(-1);
  assert.deepEqual(drain(heap), [-1, 0, 1]);
});

test('behaves as a max-heap with a reverse comparator', () => {
  assert.deepEqual(drain(heapOf([10, 30, 20], (a, b) => b - a)), [30, 20, 10]);
});

test('orders custom objects with the comparator', () => {
  const heap = new MinHeap<{ id: string; priority: number }>((a, b) => a.priority - b.priority);
  heap.push({ id: 'c', priority: 3 });
  heap.push({ id: 'a', priority: 1 });
  heap.push({ id: 'b', priority: 2 });
  assert.deepEqual(drain(heap).map((task) => task.id), ['a', 'b', 'c']);
});

test('returns every distinct object that shares a priority', () => {
  const heap = new MinHeap<{ id: string; priority: number }>((a, b) => a.priority - b.priority);
  const a = { id: 'a', priority: 1 };
  const b = { id: 'b', priority: 1 };
  const c = { id: 'c', priority: 0 };
  [a, b, c].forEach((task) => heap.push(task));
  assert.equal(heap.pop(), c);
  assert.deepEqual(new Set(drain(heap)), new Set([a, b]));
});

test('clear empties the heap', () => {
  const heap = heapOf([3, 1, 2]);
  heap.clear();
  assert.equal(heap.size, 0);
  assert.equal(heap.isEmpty(), true);
  assert.equal(heap.peek(), undefined);
  assert.equal(heap.pop(), undefined);
});

test('can be reused after clear', () => {
  const heap = heapOf([3, 1, 2]);
  heap.clear();
  heap.push(9);
  heap.push(8);
  assert.deepEqual(drain(heap), [8, 9]);
});

test('toSortedArray returns elements in comparator order', () => {
  assert.deepEqual(heapOf([3, 1, 2]).toSortedArray(), [1, 2, 3]);
  assert.deepEqual(heapOf([3, 1, 2], (a, b) => b - a).toSortedArray(), [3, 2, 1]);
  assert.deepEqual(heapOf([]).toSortedArray(), []);
});

test('toSortedArray leaves size, peek and pop order unchanged', () => {
  const heap = heapOf([5, 2, 8, 1]);
  heap.toSortedArray();
  assert.equal(heap.size, 4);
  assert.equal(heap.peek(), 1);
  assert.deepEqual(drain(heap), [1, 2, 5, 8]);
});

test('toSortedArray result is independent of the heap', () => {
  const heap = heapOf([2, 1]);
  const sorted = heap.toSortedArray();
  sorted.length = 0;
  sorted.push(-100);
  assert.deepEqual(drain(heap), [1, 2]);
});

test('sorts a large input', () => {
  const values = randomInts(10_000);
  assert.deepEqual(drain(heapOf(values)), [...values].sort(ascending));
});

test('matches a sorted-array model across interleaved push and pop', () => {
  const heap = heapOf([]);
  const model: number[] = [];
  for (const value of randomInts(3000, 42)) {
    if (value % 3 === 0) {
      assert.equal(heap.pop(), model.shift());
    } else {
      heap.push(value);
      model.push(value);
      model.sort(ascending);
    }
    assert.equal(heap.size, model.length);
    assert.equal(heap.peek(), model[0]);
  }
});

test('stores undefined as a real element ordered by the comparator', () => {
  // undefined sorts first here, unlike the Array.prototype.sort default.
  const heap = new MinHeap<number | undefined>((a, b) => (a ?? -Infinity) === (b ?? -Infinity) ? 0 : (a ?? -Infinity) < (b ?? -Infinity) ? -1 : 1);
  [2, undefined, 1].forEach((value) => heap.push(value));
  assert.deepEqual(heap.toSortedArray(), [undefined, 1, 2]);
  assert.equal(heap.size, 3);
  assert.equal(heap.pop(), undefined);
  assert.equal(heap.size, 2);
  assert.equal(heap.pop(), 1);
  assert.equal(heap.pop(), 2);
});

test('push and pop use a logarithmic number of comparisons', () => {
  let calls = 0;
  const heap = new MinHeap<number>((a, b) => {
    calls += 1;
    return a - b;
  });
  for (let value = 4096; value > 0; value -= 1) heap.push(value);
  calls = 0;
  heap.push(0); // worst case: travels from a leaf to the root
  assert.ok(calls <= 12, `push used ${calls} comparisons`);
  calls = 0;
  heap.pop();
  assert.ok(calls <= 24, `pop used ${calls} comparisons`);
  calls = 0;
  heap.peek();
  assert.equal(calls, 0);
});
