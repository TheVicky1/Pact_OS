import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSlidingWindow,
  countWindowEvents,
  recordWindowEvent,
  type SlidingWindowState,
} from '../src/lib/data/sliding-window';

test('createSlidingWindow returns a fresh empty state', () => {
  const first = createSlidingWindow();
  const second = createSlidingWindow();

  assert.deepEqual(first, { timestampsMs: [] });
  assert.notEqual(first, second);
});

test('recordWindowEvent appends the event at nowMs', () => {
  const initial = createSlidingWindow();
  const next = recordWindowEvent(initial, 1000, 500);

  assert.deepEqual(next.timestampsMs, [500]);
  assert.deepEqual(initial.timestampsMs, []);
});

test('countWindowEvents uses a strictly half-open window', () => {
  const state: SlidingWindowState = {
    timestampsMs: [999, 1000, 1001, 1500, 2000, 2001],
  };

  // Window is (1000, 2000]: 1000 is expired, 2000 is included, 2001 is future.
  assert.equal(countWindowEvents(state, 1000, 2000), 3);
});

test('recordWindowEvent evicts expired and future events before appending', () => {
  const state: SlidingWindowState = {
    timestampsMs: [999, 1000, 1500, 2000, 2500],
  };

  const next = recordWindowEvent(state, 1000, 2000);

  assert.deepEqual(next.timestampsMs, [1500, 2000, 2000]);
  assert.deepEqual(state.timestampsMs, [999, 1000, 1500, 2000, 2500]);
});

test('events remain visible at the upper inclusive boundary and expire after the window passes', () => {
  let state = createSlidingWindow();
  state = recordWindowEvent(state, 100, 100);

  assert.equal(countWindowEvents(state, 100, 100), 1);
  assert.equal(countWindowEvents(state, 100, 199), 1);
  // At nowMs=200 the event at 100 falls on the excluded lower boundary.
  assert.equal(countWindowEvents(state, 100, 200), 0);

  const expired = recordWindowEvent(state, 100, 200);
  assert.deepEqual(expired.timestampsMs, [200]);
});

test('keeps events at nowMs when the window is below floating-point precision', () => {
  const recorded = recordWindowEvent(createSlidingWindow(), Number.MIN_VALUE, 1);

  assert.deepEqual(recorded.timestampsMs, [1]);
  assert.equal(countWindowEvents(recorded, Number.MIN_VALUE, 1), 1);
  assert.deepEqual(recordWindowEvent(recorded, Number.MIN_VALUE, 1).timestampsMs, [1, 1]);
});

test('does not mutate the input timestamps array', () => {
  const timestamps = Object.freeze([100, 200, 300]);
  const state: SlidingWindowState = { timestampsMs: timestamps };

  const recorded = recordWindowEvent(state, 250, 300);
  const count = countWindowEvents(state, 250, 300);

  assert.equal(count, 3);
  assert.notEqual(recorded.timestampsMs, timestamps);
  assert.deepEqual(recorded.timestampsMs, [100, 200, 300, 300]);
  assert.deepEqual(timestamps, [100, 200, 300]);
});

test('validates windowMs', () => {
  const state = createSlidingWindow();

  for (const invalid of [0, -1, -100, NaN, Infinity, -Infinity]) {
    assert.throws(() => recordWindowEvent(state, invalid, 1000), RangeError);
    assert.throws(() => countWindowEvents(state, invalid, 1000), RangeError);
  }
});

test('validates nowMs when provided', () => {
  const state = createSlidingWindow();

  for (const invalid of [NaN, Infinity, -Infinity]) {
    assert.throws(() => recordWindowEvent(state, 1000, invalid), RangeError);
    assert.throws(() => countWindowEvents(state, 1000, invalid), RangeError);
  }
});

test('validates state and timestamps', () => {
  assert.throws(
    () => recordWindowEvent(null as unknown as SlidingWindowState, 1000, 1),
    TypeError
  );
  assert.throws(
    () =>
      countWindowEvents(
        { timestampsMs: 'not-an-array' } as unknown as SlidingWindowState,
        1000,
        1
      ),
    TypeError
  );
  assert.throws(
    () =>
      countWindowEvents(
        { timestampsMs: [1, NaN] } as unknown as SlidingWindowState,
        1000,
        1
      ),
    TypeError
  );
  assert.throws(
    () =>
      recordWindowEvent(
        { timestampsMs: [1, '2'] } as unknown as SlidingWindowState,
        1000,
        1
      ),
    TypeError
  );
});

test('defaults nowMs to the current time when omitted', () => {
  const now = Date.now();
  const state = recordWindowEvent(createSlidingWindow(), 60_000);
  const recordedAt = state.timestampsMs[0];

  assert.equal(state.timestampsMs.length, 1);
  assert.ok(recordedAt >= now && recordedAt <= Date.now());
  assert.equal(countWindowEvents(state, 60_000), 1);
});
