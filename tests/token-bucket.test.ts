import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createTokenBucket,
  consumeTokens,
  type TokenBucketConfig,
  type TokenBucketState,
} from "../src/lib/data/token-bucket";

const CONFIG: TokenBucketConfig = { capacity: 10, refillRatePerSecond: 1 };

const FP_CAPACITY: number = 0.3;
const FP_RATE: number = 1;

describe("createTokenBucket", () => {
  it("creates a full bucket at the given timestamp", () => {
    const state = createTokenBucket(CONFIG, 1000);
    assert.deepEqual(state, { tokens: 10, lastRefillMs: 1000 });
  });

  it("creates a full bucket with a fractional capacity", () => {
    const state = createTokenBucket({ capacity: 2.5, refillRatePerSecond: 0.5 }, 0);
    assert.deepEqual(state, { tokens: 2.5, lastRefillMs: 0 });
  });

  it("uses the current time when nowMs is omitted", () => {
    const before = Date.now();
    const state = createTokenBucket(CONFIG);
    const after = Date.now();
    assert.equal(state.tokens, 10);
    assert.ok(state.lastRefillMs >= before && state.lastRefillMs <= after);
  });

  it("throws RangeError for invalid capacity", () => {
    assert.throws(() => createTokenBucket({ capacity: 0, refillRatePerSecond: 1 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: -1, refillRatePerSecond: 1 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: NaN, refillRatePerSecond: 1 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: Infinity, refillRatePerSecond: 1 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: -Infinity, refillRatePerSecond: 1 }, 0), RangeError);
  });

  it("throws RangeError for invalid refillRatePerSecond", () => {
    assert.throws(() => createTokenBucket({ capacity: 10, refillRatePerSecond: 0 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: 10, refillRatePerSecond: -2 }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: 10, refillRatePerSecond: NaN }, 0), RangeError);
    assert.throws(() => createTokenBucket({ capacity: 10, refillRatePerSecond: Infinity }, 0), RangeError);
  });

  it("throws RangeError for non-finite nowMs", () => {
    assert.throws(() => createTokenBucket(CONFIG, NaN), RangeError);
    assert.throws(() => createTokenBucket(CONFIG, Infinity), RangeError);
    assert.throws(() => createTokenBucket(CONFIG, -Infinity), RangeError);
  });
});

describe("consumeTokens - allowed", () => {
  it("consumes the default cost of 1 token", () => {
    const state = createTokenBucket(CONFIG, 0);
    const result = consumeTokens(state, CONFIG, undefined, 0);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 9);
    assert.equal(result.retryAfterMs, 0);
    assert.deepEqual(result.nextState, { tokens: 9, lastRefillMs: 0 });
  });

  it("consumes a custom cost", () => {
    const state: TokenBucketState = { tokens: 10, lastRefillMs: 0 };
    const result = consumeTokens(state, CONFIG, 4, 0);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 6);
    assert.equal(result.retryAfterMs, 0);
    assert.deepEqual(result.nextState, { tokens: 6, lastRefillMs: 0 });
  });

  it("allows consumption exactly equal to the available tokens", () => {
    const state: TokenBucketState = { tokens: 3, lastRefillMs: 1000 };
    const result = consumeTokens(state, CONFIG, 3, 1000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);
    assert.equal(result.retryAfterMs, 0);
    assert.deepEqual(result.nextState, { tokens: 0, lastRefillMs: 1000 });
  });

  it("allows cost equal to capacity when the bucket is full", () => {
    const state = createTokenBucket(CONFIG, 500);
    const result = consumeTokens(state, CONFIG, 10, 500);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);
  });

  it("refills based on elapsed time before consuming", () => {
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    // 3 seconds at 1 token/second refills 3 tokens; consuming 2 leaves 1.
    const result = consumeTokens(state, CONFIG, 2, 3000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 1);
    assert.deepEqual(result.nextState, { tokens: 1, lastRefillMs: 3000 });
  });

  it("refills fractionally with a fractional rate", () => {
    const config: TokenBucketConfig = { capacity: 10, refillRatePerSecond: 0.5 };
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    // 4 seconds at 0.5 tokens/second refills 2 tokens.
    const result = consumeTokens(state, config, 2, 4000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);
  });

  it("caps refilled tokens at capacity", () => {
    const state: TokenBucketState = { tokens: 9, lastRefillMs: 0 };
    // 100 seconds would refill 100 tokens, but the bucket caps at 10.
    const result = consumeTokens(state, CONFIG, 10, 100_000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);
    assert.deepEqual(result.nextState, { tokens: 0, lastRefillMs: 100_000 });
  });

  it("chains through nextState across sequential consumptions", () => {
    let state = createTokenBucket(CONFIG, 0);
    let result = consumeTokens(state, CONFIG, 6, 0);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 4);

    state = result.nextState;
    result = consumeTokens(state, CONFIG, 4, 0);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);

    state = result.nextState;
    // 5 seconds later 5 tokens have refilled.
    result = consumeTokens(state, CONFIG, 5, 5000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 0);
  });
});

describe("consumeTokens - denied", () => {
  it("denies when there are insufficient tokens and reports retryAfterMs", () => {
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    const result = consumeTokens(state, CONFIG, 1, 0);
    assert.equal(result.allowed, false);
    assert.equal(result.remainingTokens, 0);
    // Need 1 more token at 1 token/second.
    assert.equal(result.retryAfterMs, 1000);
    assert.deepEqual(result.nextState, { tokens: 0, lastRefillMs: 0 });
  });

  it("keeps refilled tokens (without deducting) when denied", () => {
    const state: TokenBucketState = { tokens: 1, lastRefillMs: 0 };
    // After 2s: 1 + 2 = 3 tokens, still short of cost 5.
    const result = consumeTokens(state, CONFIG, 5, 2000);
    assert.equal(result.allowed, false);
    assert.equal(result.remainingTokens, 3);
    assert.equal(result.retryAfterMs, 2000);
    assert.deepEqual(result.nextState, { tokens: 3, lastRefillMs: 2000 });
  });

  it("computes retryAfterMs from the refill rate", () => {
    const config: TokenBucketConfig = { capacity: 10, refillRatePerSecond: 2 };
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    // Need 3 tokens at 2 tokens/second -> 1500ms.
    const result = consumeTokens(state, config, 3, 0);
    assert.equal(result.allowed, false);
    assert.equal(result.retryAfterMs, 1500);
  });

  it("rounds retryAfterMs up with Math.ceil", () => {
    const config: TokenBucketConfig = { capacity: 10, refillRatePerSecond: 3 };
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    // Need 1 token at 3 tokens/second -> 333.33...ms -> ceil to 334.
    const result = consumeTokens(state, config, 1, 0);
    assert.equal(result.allowed, false);
    assert.equal(result.retryAfterMs, 334);
  });

  it("succeeds after waiting exactly retryAfterMs", () => {
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    const denied = consumeTokens(state, CONFIG, 2, 0);
    assert.equal(denied.allowed, false);
    assert.equal(denied.retryAfterMs, 2000);

    const allowed = consumeTokens(denied.nextState, CONFIG, 2, denied.retryAfterMs);
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.remainingTokens, 0);
    assert.equal(allowed.retryAfterMs, 0);
  });
});

describe("consumeTokens - immutability", () => {
  it("does not mutate the input state", () => {
    const state: TokenBucketState = { tokens: 5, lastRefillMs: 1000 };
    const result = consumeTokens(state, CONFIG, 2, 3000);
    assert.deepEqual(state, { tokens: 5, lastRefillMs: 1000 });
    assert.notEqual(result.nextState, state);
  });

  it("does not mutate state or config when denied", () => {
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    const config: TokenBucketConfig = { capacity: 10, refillRatePerSecond: 1 };
    consumeTokens(state, config, 5, 1000);
    assert.deepEqual(state, { tokens: 0, lastRefillMs: 0 });
    assert.deepEqual(config, { capacity: 10, refillRatePerSecond: 1 });
  });
});

describe("consumeTokens - validation", () => {
  const state: TokenBucketState = { tokens: 10, lastRefillMs: 1000 };

  it("throws RangeError for invalid config", () => {
    assert.throws(() => consumeTokens(state, { capacity: 0, refillRatePerSecond: 1 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: -1, refillRatePerSecond: 1 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: NaN, refillRatePerSecond: 1 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: Infinity, refillRatePerSecond: 1 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: 10, refillRatePerSecond: 0 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: 10, refillRatePerSecond: -1 }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: 10, refillRatePerSecond: NaN }, 1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, { capacity: 10, refillRatePerSecond: Infinity }, 1, 1000), RangeError);
  });

  it("throws RangeError for invalid cost", () => {
    assert.throws(() => consumeTokens(state, CONFIG, 0, 1000), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, -1, 1000), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, NaN, 1000), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, Infinity, 1000), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, -Infinity, 1000), RangeError);
  });

  it("throws RangeError when cost exceeds capacity", () => {
    assert.throws(() => consumeTokens(state, CONFIG, 11, 1000), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, 10.5, 1000), RangeError);
  });

  it("throws RangeError when nowMs is before lastRefillMs", () => {
    assert.throws(() => consumeTokens(state, CONFIG, 1, 999), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, 1, 0), RangeError);
  });

  it("allows nowMs equal to lastRefillMs", () => {
    const result = consumeTokens(state, CONFIG, 1, 1000);
    assert.equal(result.allowed, true);
    assert.equal(result.remainingTokens, 9);
  });

  it("throws RangeError for non-finite state fields", () => {
    assert.throws(() => consumeTokens({ tokens: NaN, lastRefillMs: 0 }, CONFIG, 1, 0), RangeError);
    assert.throws(() => consumeTokens({ tokens: Infinity, lastRefillMs: 0 }, CONFIG, 1, 0), RangeError);
    assert.throws(() => consumeTokens({ tokens: -Infinity, lastRefillMs: 0 }, CONFIG, 1, 0), RangeError);
    assert.throws(() => consumeTokens({ tokens: 5, lastRefillMs: NaN }, CONFIG, 1, 0), RangeError);
    assert.throws(() => consumeTokens({ tokens: 5, lastRefillMs: Infinity }, CONFIG, 1, 0), RangeError);
  });

  it("throws RangeError for non-finite nowMs", () => {
    assert.throws(() => consumeTokens(state, CONFIG, 1, NaN), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, 1, Infinity), RangeError);
    assert.throws(() => consumeTokens(state, CONFIG, 1, -Infinity), RangeError);
  });
});

describe("consumeTokens - floating-point regression", () => {
  it("handles floating-point error at consumption boundary (0.3 capacity)", () => {
    const config: TokenBucketConfig = { capacity: FP_CAPACITY, refillRatePerSecond: FP_RATE };
    // Consume 0.1 from a fresh bucket at timestamp 0
    let state = createTokenBucket(config, 0);
    let result = consumeTokens(state, config, 0.1, 0);
    assert.equal(result.allowed, true);
    assert.ok(result.remainingTokens >= 0.1999, "remainingTokens should be near 0.2");
    assert.equal(result.retryAfterMs, 0);

    // Consume 0.2 at the same timestamp with the remaining balance
    state = result.nextState;
    result = consumeTokens(state, config, 0.2, 0);
    assert.equal(result.allowed, true, "consuming 0.2 should succeed after consuming 0.1 from 0.3 capacity");
    assert.ok(result.remainingTokens >= 0, "remainingTokens should be non-negative");
  });

  it("handles floating-point error on retry at reported deadline", () => {
    const config: TokenBucketConfig = { capacity: 1, refillRatePerSecond: 0.05 };
    // Empty state at 0, cost 1, first timestamp 7
    let state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    let result = consumeTokens(state, config, 1, 7);
    assert.equal(result.allowed, false);
    assert.equal(result.retryAfterMs, 19993);

    // After waiting 19993ms, bucket should have ~1 token; retry at 20000 succeeds
    state = result.nextState;
    result = consumeTokens(state, config, 1, 20000);
    assert.equal(result.allowed, true, "retrying at 20000 should succeed after 19993ms delay");
    assert.equal(result.retryAfterMs, 0);

    // Bucket is now empty after consumption; retry at 20001 needs more refill time
    state = result.nextState;
    result = consumeTokens(state, config, 1, 20001);
    assert.equal(result.allowed, false, "retrying at 20001 should fail as bucket is empty");
  });
});

describe("consumeTokens - denied regression", () => {
  it("enforces minimum retryAfterMs of 1 on denied path", () => {
    const config: TokenBucketConfig = { capacity: 1e-300, refillRatePerSecond: 1e24 };
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    const result = consumeTokens(state, config, 1e-300, 0);
    assert.equal(result.allowed, false);
    // Minimum delay should be 1ms, not 0
    assert.equal(result.retryAfterMs, 1, "retryAfterMs should be at least 1");
  });

  it("does not allow consumption when cost exceeds capacity", () => {
    const config: TokenBucketConfig = { capacity: 1e-300, refillRatePerSecond: 1e24 };
    const state: TokenBucketState = { tokens: 0, lastRefillMs: 0 };
    assert.throws(() => consumeTokens(state, config, 1, 0), RangeError, "cost must not exceed capacity");
  });
});
