import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCspHeader, formatCspNonce, type CspDirectives } from '../src/lib/security/csp-builder';

describe('formatCspNonce', () => {
  it('wraps base64 and base64url nonces', () => {
    assert.equal(formatCspNonce('abc123+/=='), "'nonce-abc123+/=='");
    assert.equal(formatCspNonce('a-b_c'), "'nonce-a-b_c'");
  });

  it('rejects empty and unsafe nonces', () => {
    for (const bad of ['', "a'b", 'a b', 'a;b', 'a\r', 'a\n', '===']) {
      assert.throws(() => formatCspNonce(bad), RangeError);
    }
  });
});

describe('buildCspHeader', () => {
  it('builds a semicolon-delimited header in insertion order', () => {
    const header = buildCspHeader({
      'default-src': ["'self'"],
      'script-src': ["'self'", formatCspNonce('abc')],
      'frame-ancestors': ["'none'"],
      upgradeInsecureRequests: true,
    });
    assert.equal(
      header,
      "default-src 'self'; script-src 'self' 'nonce-abc'; frame-ancestors 'none'; upgrade-insecure-requests",
    );
  });

  it('deduplicates sources while preserving order', () => {
    assert.equal(
      buildCspHeader({ 'img-src': ['data:', "'self'", 'data:', "'self'"] }),
      "img-src data: 'self'",
    );
  });

  it('rejects injection and malformed source values', () => {
    for (const bad of ['a;b', 'a\rb', 'a\nb', 'a,b', 'a b', 'a\tb', 'a\0b', '']) {
      assert.throws(() => buildCspHeader({ 'connect-src': [bad] }), RangeError);
    }
  });

  it('rejects unknown directive names and non-array values', () => {
    assert.throws(() => buildCspHeader({ 'evil; script-src': ['*'] } as CspDirectives), RangeError);
    assert.throws(
      () => buildCspHeader({ 'script-src': "'self'" } as unknown as CspDirectives),
      RangeError,
    );
  });

  it('handles empty, undefined and disabled options', () => {
    assert.equal(buildCspHeader({}), '');
    assert.equal(buildCspHeader({ 'object-src': [] }), 'object-src');
    assert.equal(buildCspHeader({ 'font-src': undefined, upgradeInsecureRequests: false }), '');
  });
});
