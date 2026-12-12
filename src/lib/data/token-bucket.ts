/**
 * Deterministic Token Bucket Rate Limiter State Machine
 *
 * Pure, immutable token-bucket logic parameterized by an explicit
 * `nowMs` timestamp so callers and tests can evaluate quota without
 * real timers. When `nowMs` is omitted, the current time is used.
 */

export interface TokenBucketConfig {
  capacity: number;
  refillRatePerSecond: number;
}

export interface TokenBucketState {
  tokens: number;
  lastRefillMs: number;
}

export interface ConsumeResult {
  allowed: boolean;
  remainingTokens: number;
  retryAfterMs: number;
  nextState: TokenBucketState;
}

function assertFinite(name: string, value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
}

function validateConfig(config: TokenBucketConfig): void {
  if (config === null || typeof config !== "object") {
    throw new RangeError("config must be an object with capacity and refillRatePerSecond");
  }
  assertFinite("capacity", config.capacity);
  assertFinite("refillRatePerSecond", config.refillRatePerSecond);
  if (config.capacity <= 0) {
    throw new RangeError("capacity must be greater than 0");
  }
  if (config.refillRatePerSecond <= 0) {
    throw new RangeError("refillRatePerSecond must be greater than 0");
  }
}

function validateState(state: TokenBucketState): void {
  if (state === null || typeof state !== "object") {
    throw new RangeError("state must be an object with tokens and lastRefillMs");
  }
  assertFinite("state.tokens", state.tokens);
  assertFinite("state.lastRefillMs", state.lastRefillMs);
}

function resolveNow(nowMs: number | undefined): number {
  const now = nowMs === undefined ? Date.now() : nowMs;
  assertFinite("nowMs", now);
  return now;
}

/**
 * Creates a fresh token bucket state filled to `config.capacity`
 * as of `nowMs` (defaults to the current time).
 */
export function createTokenBucket(
  config: TokenBucketConfig,
  nowMs?: number
): TokenBucketState {
  validateConfig(config);
  const now = resolveNow(nowMs);
  return {
    tokens: config.capacity,
    lastRefillMs: now,
  };
}

/**
 * Attempts to consume `cost` tokens (default 1) as of `nowMs`
 * (defaults to the current time).
 *
 * Refills tokens deterministically based on elapsed time, capped at
 * `config.capacity`. The input `state` is never mutated; the returned
 * `nextState` reflects refilled (and, when allowed, deducted) tokens.
 */
export function consumeTokens(
  state: TokenBucketState,
  config: TokenBucketConfig,
  cost: number = 1,
  nowMs?: number
): ConsumeResult {
  validateConfig(config);
  validateState(state);

  const effectiveCost = cost;
  assertFinite("cost", effectiveCost);
  if (effectiveCost <= 0) {
    throw new RangeError("cost must be greater than 0");
  }
  if (effectiveCost > config.capacity) {
    throw new RangeError("cost must not exceed capacity");
  }

  const now = resolveNow(nowMs);
  if (now < state.lastRefillMs) {
    throw new RangeError("nowMs must not be before state.lastRefillMs");
  }

  const elapsedSeconds = (now - state.lastRefillMs) / 1000;
  const refilled = Math.min(
    config.capacity,
    state.tokens + elapsedSeconds * config.refillRatePerSecond
  );

  const scale = Math.max(Math.abs(refilled), Math.abs(effectiveCost));
  const epsilon = Number.EPSILON * scale;
  if (refilled + epsilon >= effectiveCost) {
    let remainingTokens = refilled - effectiveCost;
    if (remainingTokens < 0 && remainingTokens > -epsilon) {
      remainingTokens = 0;
    }
    return {
      allowed: true,
      remainingTokens,
      retryAfterMs: 0,
      nextState: {
        tokens: remainingTokens,
        lastRefillMs: now,
      },
    };
  }

  const retryAfterMs = Math.max(1, Math.ceil(
    ((effectiveCost - refilled) / config.refillRatePerSecond) * 1000
  ));
  return {
    allowed: false,
    remainingTokens: refilled,
    retryAfterMs,
    nextState: {
      tokens: refilled,
      lastRefillMs: now,
    },
  };
}
