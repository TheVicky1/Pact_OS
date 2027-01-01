/**
 * Immutable Sliding Window Event Frequency Counter
 *
 * Pure, immutable helpers for measuring event frequency in a rolling window.
 * Callers pass explicit `nowMs` timestamps so tests and callers can evaluate
 * windows without relying on real timers.
 */

export interface SlidingWindowState {
  timestampsMs: readonly number[];
}

function assertWindowMs(windowMs: number): void {
  if (typeof windowMs !== "number" || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError("windowMs must be a positive finite number");
  }
}

function assertValidState(state: SlidingWindowState): void {
  if (
    state === null ||
    typeof state !== "object" ||
    !Array.isArray(state.timestampsMs)
  ) {
    throw new TypeError("state.timestampsMs must be an array of finite numbers");
  }

  for (const timestamp of state.timestampsMs) {
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
      throw new TypeError("state.timestampsMs must contain only finite numbers");
    }
  }
}

function resolveNow(nowMs: number | undefined): number {
  const now = nowMs === undefined ? Date.now() : nowMs;
  if (typeof now !== "number" || !Number.isFinite(now)) {
    throw new RangeError("nowMs must be a finite number");
  }
  return now;
}

function isInWindow(timestamp: number, nowMs: number, windowMs: number): boolean {
  // Keep the inclusive upper endpoint even when subtraction rounds to nowMs.
  return timestamp === nowMs || (timestamp > nowMs - windowMs && timestamp <= nowMs);
}

/**
 * Creates an empty sliding-window state.
 */
export function createSlidingWindow(): SlidingWindowState {
  return { timestampsMs: [] };
}

/**
 * Records an event at `nowMs` (defaults to the current time) and returns a
 * new state containing only events inside the half-open window
 * `(nowMs - windowMs, nowMs]`. The input state is never mutated.
 */
export function recordWindowEvent(
  state: SlidingWindowState,
  windowMs: number,
  nowMs?: number
): SlidingWindowState {
  assertValidState(state);
  assertWindowMs(windowMs);
  const now = resolveNow(nowMs);

  const retained = state.timestampsMs.filter((timestamp) =>
    isInWindow(timestamp, now, windowMs)
  );

  return { timestampsMs: [...retained, now] };
}

/**
 * Counts events inside the half-open window `(nowMs - windowMs, nowMs]` as of
 * `nowMs` (defaults to the current time). The input state is never mutated.
 */
export function countWindowEvents(
  state: SlidingWindowState,
  windowMs: number,
  nowMs?: number
): number {
  assertValidState(state);
  assertWindowMs(windowMs);
  const now = resolveNow(nowMs);

  let count = 0;
  for (const timestamp of state.timestampsMs) {
    if (isInWindow(timestamp, now, windowMs)) {
      count += 1;
    }
  }
  return count;
}
