import test from 'node:test';
import assert from 'node:assert/strict';
import { RingBuffer } from '../src/lib/data/ring-buffer';

function bufferOf(capacity: number, values: number[]): RingBuffer<number> {
  const buffer = new RingBuffer<number>(capacity);
  values.forEach((value) => buffer.push(value));
  return buffer;
}

test('throws RangeError for an invalid capacity', () => {
  for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => new RingBuffer<number>(invalid), RangeError);
  }
});

test('accepts a very large capacity without preallocating', () => {
  const buffer = bufferOf(Number.MAX_SAFE_INTEGER, [1, 2]);
  assert.equal(buffer.capacity, Number.MAX_SAFE_INTEGER);
  assert.deepEqual(buffer.toArray(), [1, 2]);
});

test('a new buffer is empty', () => {
  const buffer = new RingBuffer<number>(3);
  assert.equal(buffer.capacity, 3);
  assert.equal(buffer.size, 0);
  assert.equal(buffer.isEmpty(), true);
  assert.equal(buffer.isFull(), false);
  assert.equal(buffer.shift(), undefined);
  assert.equal(buffer.peekOldest(), undefined);
  assert.equal(buffer.peekNewest(), undefined);
  assert.deepEqual(buffer.toArray(), []);
});

test('push evicts the oldest item only when full', () => {
  const buffer = new RingBuffer<number>(2);
  assert.equal(buffer.push(1), undefined);
  assert.equal(buffer.push(2), undefined);
  assert.equal(buffer.isFull(), true);
  assert.equal(buffer.push(3), 1);
  assert.equal(buffer.size, 2);
  assert.deepEqual(buffer.toArray(), [2, 3]);
});

test('keeps chronological order across several wraparounds', () => {
  const buffer = bufferOf(3, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(buffer.toArray(), [6, 7, 8]);
  assert.equal(buffer.peekOldest(), 6);
  assert.equal(buffer.peekNewest(), 8);
});

test('works with capacity one', () => {
  const buffer = bufferOf(1, [1]);
  assert.equal(buffer.push(2), 1);
  assert.equal(buffer.peekOldest(), 2);
  assert.equal(buffer.peekNewest(), 2);
});

test('toArray returns an independent copy and does not mutate', () => {
  const buffer = bufferOf(3, [1, 2, 3, 4]);
  const copy = buffer.toArray();
  copy.length = 0;
  assert.equal(buffer.size, 3);
  assert.deepEqual(buffer.toArray(), [2, 3, 4]);
});

test('clear empties the buffer and allows reuse', () => {
  const buffer = bufferOf(3, [1, 2, 3, 4]);
  buffer.clear();
  assert.equal(buffer.isEmpty(), true);
  assert.equal(buffer.peekOldest(), undefined);
  buffer.push(9);
  assert.deepEqual(buffer.toArray(), [9]);
});

test('treats a stored undefined as a real item', () => {
  const buffer = new RingBuffer<number | undefined>(2);
  buffer.push(undefined);
  buffer.push(1);
  assert.equal(buffer.size, 2);
  assert.deepEqual(buffer.toArray(), [undefined, 1]);
});

test('matches an array model across interleaved push and shift', () => {
  for (const capacity of [1, 2, 5, 8]) {
    const buffer = new RingBuffer<number>(capacity);
    const model: number[] = [];
    let state = 42;
    for (let step = 0; step < 2000; step += 1) {
      state = (state * 48271) % 2147483647;
      if (state % 3 === 0) {
        assert.equal(buffer.shift(), model.shift());
      } else {
        const evicted = model.length === capacity ? model.shift() : undefined;
        model.push(step);
        assert.equal(buffer.push(step), evicted);
      }
      assert.deepEqual(buffer.toArray(), model);
      assert.equal(buffer.peekOldest(), model[0]);
      assert.equal(buffer.peekNewest(), model[model.length - 1]);
    }
  }
});
