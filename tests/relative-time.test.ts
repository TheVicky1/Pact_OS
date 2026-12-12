import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatRelativeTime } from '../src/lib/time/relative-time.js';

describe('relative-time', () => {
  const base = 1_700_000_000_000;

  it('returns "just now" within threshold', () => {
    assert.equal(formatRelativeTime(base - 10_000, base), 'just now');
    assert.equal(formatRelativeTime(base + 29_000, base), 'just now');
    assert.equal(formatRelativeTime(base - 5_000, base, { justNowThresholdSeconds: 0 }), '5s ago');
  });

  it('formats past and future times in compact style', () => {
    assert.equal(formatRelativeTime(base - 45_000, base), '45s ago');
    assert.equal(formatRelativeTime(base - 5 * 60_000, base), '5m ago');
    assert.equal(formatRelativeTime(base - 2 * 3600_000, base), '2h ago');
    assert.equal(formatRelativeTime(base + 3 * 86400_000, base), 'in 3d');
    assert.equal(formatRelativeTime(base + 40 * 86400_000, base), 'in 1mo');
    assert.equal(formatRelativeTime(base - 400 * 86400_000, base), '1y ago');
  });

  it('formats past and future times in verbose style with singular/plural', () => {
    assert.equal(formatRelativeTime(base - 3600_000, base, { style: 'verbose' }), '1 hour ago');
    assert.equal(formatRelativeTime(base - 2 * 3600_000, base, { style: 'verbose' }), '2 hours ago');
    assert.equal(formatRelativeTime(base + 86400_000, base, { style: 'verbose' }), 'in 1 day');
    assert.equal(formatRelativeTime(base + 3 * 86400_000, base, { style: 'verbose' }), 'in 3 days');
  });

  it('accepts Date instances and throws on invalid inputs', () => {
    assert.equal(formatRelativeTime(new Date(base - 120_000), new Date(base)), '2m ago');
    assert.throws(() => formatRelativeTime(NaN, base), TypeError);
    assert.throws(() => formatRelativeTime(new Date('invalid'), base), TypeError);
    assert.throws(() => formatRelativeTime(base, Infinity), TypeError);
    assert.throws(
      () => formatRelativeTime(base, base, { justNowThresholdSeconds: -1 }),
      RangeError,
    );
  });
});
