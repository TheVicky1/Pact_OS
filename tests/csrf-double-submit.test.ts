import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MIN_SECRET_LENGTH,
  generateCsrfToken,
  verifyCsrfToken,
} from '../src/lib/security/csrf-double-submit';

const SECRET = 'correct-horse-battery-staple';
const SESSION = 'session-42';

/** Build a token whose signature byte is flipped, keeping it valid base64url. */
function tamperSignature(token: string): string {
  const [nonce, signature] = token.split('.');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const last = signature[signature.length - 1];
  const replacement = alphabet[(alphabet.indexOf(last) + 1) % alphabet.length];
  return `${nonce}.${signature.slice(0, -1)}${replacement}`;
}

describe('generateCsrfToken', () => {
  it('produces a nonce.signature pair with the documented shape', () => {
    const token = generateCsrfToken(SESSION, SECRET);
    const parts = token.split('.');

    assert.equal(parts.length, 2);
    assert.equal(parts[0].length, 43);
    assert.equal(parts[1].length, 43);
    assert.match(parts[0], /^[A-Za-z0-9_-]{43}$/);
    assert.match(parts[1], /^[A-Za-z0-9_-]{43}$/);
  });

  it('does not embed the session id or the secret in the token', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.equal(token.includes(SESSION), false);
    assert.equal(token.includes(SECRET), false);
  });

  it('draws a fresh nonce on every call', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generateCsrfToken(SESSION, SECRET)));

    assert.equal(tokens.size, 50);
  });

  it('rejects a secret shorter than the minimum length', () => {
    assert.equal(MIN_SECRET_LENGTH, 16);
    assert.throws(() => generateCsrfToken(SESSION, 'short'), /at least 16 characters/);
    assert.throws(() => generateCsrfToken(SESSION, ''), /at least 16 characters/);
  });

  it('accepts a secret of exactly the minimum length', () => {
    const token = generateCsrfToken(SESSION, 'x'.repeat(MIN_SECRET_LENGTH));

    assert.equal(verifyCsrfToken(token, SESSION, 'x'.repeat(MIN_SECRET_LENGTH)), true);
  });

  it('rejects an empty session id', () => {
    assert.throws(() => generateCsrfToken('', SECRET), /sessionId must be a non-empty string/);
  });
});

describe('verifyCsrfToken', () => {
  it('accepts a token it just generated for the same session and secret', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.equal(verifyCsrfToken(token, SESSION, SECRET), true);
  });

  it('rejects a token bound to a different session id', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.equal(verifyCsrfToken(token, 'session-43', SECRET), false);
    assert.equal(verifyCsrfToken(token, `${SESSION} `, SECRET), false);
    assert.equal(verifyCsrfToken(token, SESSION.toUpperCase(), SECRET), false);
  });

  it('rejects a token signed with a different secret', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.equal(verifyCsrfToken(token, SESSION, 'another-long-enough-secret'), false);
  });

  it('rejects a tampered signature', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.equal(verifyCsrfToken(tamperSignature(token), SESSION, SECRET), false);
  });

  it('accepts only the canonical spelling, not an alias with the same decoded bytes', () => {
    const token = generateCsrfToken(SESSION, SECRET);
    const [nonce, signature] = token.split('.');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const index = alphabet.indexOf(signature[signature.length - 1]);
    const alias = alphabet[index - (index % 4) + (((index % 4) + 1) % 4)];
    const aliased = `${nonce}.${signature.slice(0, -1)}${alias}`;

    assert.notEqual(aliased, token);
    assert.equal(
      Buffer.from(aliased.split('.')[1], 'base64url').equals(Buffer.from(signature, 'base64url')),
      true,
      'the alias must decode to the same 32 bytes for this test to be meaningful'
    );
    assert.equal(verifyCsrfToken(aliased, SESSION, SECRET), false);
  });

  it('rejects a swapped nonce that keeps the original signature', () => {
    const first = generateCsrfToken(SESSION, SECRET);
    const second = generateCsrfToken(SESSION, SECRET);
    const forged = `${first.split('.')[0]}.${second.split('.')[1]}`;

    assert.equal(verifyCsrfToken(forged, SESSION, SECRET), false);
  });

  it('rejects structurally malformed tokens without throwing', () => {
    const malformed = [
      '',
      '.',
      'no-signature',
      `${'a'.repeat(43)}.`,
      `.${'b'.repeat(43)}`,
      `${'a'.repeat(43)}.${'b'.repeat(43)}.extra`,
      `${'a'.repeat(42)}.${'b'.repeat(43)}`,
      `${'a'.repeat(44)}.${'b'.repeat(43)}`,
      `${'a'.repeat(43)}.${'b'.repeat(42)}`,
      `${'a'.repeat(43)}.${'b'.repeat(44)}`,
      `${'a'.repeat(43)}+.${'b'.repeat(43)}`,
      `${'a'.repeat(43)}.${'b'.repeat(43)}=`,
      `   ${'a'.repeat(43)}.${'b'.repeat(43)}`,
      `${'a'.repeat(43)}.${'b'.repeat(43)}\n`,
    ];

    for (const token of malformed) {
      assert.equal(verifyCsrfToken(token, SESSION, SECRET), false, `expected false for ${JSON.stringify(token)}`);
    }
  });

  it('rejects tokens whose signature is exactly 32 bytes but not the expected one', () => {
    const token = generateCsrfToken(SESSION, SECRET);
    const [nonce] = token.split('.');
    const wrongButWellFormed = Buffer.alloc(32, 7).toString('base64url');

    assert.equal(wrongButWellFormed.length, 43);
    assert.equal(verifyCsrfToken(`${nonce}.${wrongButWellFormed}`, SESSION, SECRET), false);
  });

  it('rejects a non-string token or session id', () => {
    assert.equal(verifyCsrfToken(undefined as unknown as string, SESSION, SECRET), false);
    assert.equal(verifyCsrfToken(null as unknown as string, SESSION, SECRET), false);
    assert.equal(verifyCsrfToken(42 as unknown as string, SESSION, SECRET), false);
    assert.equal(verifyCsrfToken(generateCsrfToken(SESSION, SECRET), '' as string, SECRET), false);
  });

  it('treats a weak secret as a configuration error rather than a failed verification', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.throws(() => verifyCsrfToken(token, SESSION, 'short'), /at least 16 characters/);
  });

  it('is deterministic for the same token, session and secret', () => {
    const token = generateCsrfToken(SESSION, SECRET);

    assert.deepEqual(
      Array.from({ length: 5 }, () => verifyCsrfToken(token, SESSION, SECRET)),
      [true, true, true, true, true]
    );
  });
});
