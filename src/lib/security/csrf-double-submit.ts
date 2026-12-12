import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * HMAC-bound double-submit CSRF tokens.
 *
 * A random nonce is stored client-side (the "double submit" cookie/body pair) and
 * the value the client must echo back is `nonce.signature`, where the signature is
 * `HMAC-SHA256(secret, `${nonce}.${sessionId}`)`. Binding the signature to the
 * session identifier means a token minted for one session cannot be replayed by an
 * attacker who manages to plant their own cookie value (cookie tossing), and no
 * server-side CSRF state is required: verification recomputes the signature.
 *
 * The HMAC input is unambiguous because the nonce is a fixed-length base64url string
 * (32 bytes -> 43 characters), so the `.` separator can only appear between the nonce
 * and the session identifier.
 */

/** Minimum secret length, matching the other modules in `src/lib/security`. */
export const MIN_SECRET_LENGTH = 16;

/** Nonce size in bytes. */
const NONCE_BYTES = 32;

/** Base64url without padding: 32 bytes encodes to exactly 43 characters. */
const BASE64URL_32_BYTE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Rejects secrets that are too weak to be used as an HMAC key.
 *
 * This throws rather than returning a falsy result: an unusable secret is a
 * configuration error, and silently treating every token as invalid would hide it.
 */
function assertUsableSecret(secret: string): void {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `CSRF secret must be a string of at least ${MIN_SECRET_LENGTH} characters.`
    );
  }
}

/**
 * Compute the base64url HMAC-SHA256 signature that binds `nonce` to `sessionId`.
 */
function sign(nonce: string, sessionId: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`${nonce}.${sessionId}`, 'utf8')
    .digest('base64url');
}

/**
 * Generates a signed double-submit CSRF token for `sessionId`.
 *
 * The token does not embed the session identifier, so it leaks nothing about the
 * session beyond the fact that some session exists. A fresh 32-byte nonce is drawn
 * from `randomBytes` on every call, so tokens are never reused.
 *
 * Format: `${nonceBase64Url}.${signatureBase64Url}` (43 + 1 + 43 characters).
 *
 * @throws {Error} if `secret` is shorter than {@link MIN_SECRET_LENGTH} characters,
 * or if `sessionId` is not a non-empty string.
 */
export function generateCsrfToken(sessionId: string, secret: string): string {
  assertUsableSecret(secret);

  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    throw new Error('sessionId must be a non-empty string.');
  }

  const nonce = randomBytes(NONCE_BYTES).toString('base64url');
  return `${nonce}.${sign(nonce, sessionId, secret)}`;
}

/**
 * Verifies a token produced by {@link generateCsrfToken} against the session it is
 * supposed to belong to.
 *
 * Returns `false` for every malformed, tampered, truncated, or session-mismatched
 * input instead of throwing, so callers can treat the result as a plain allow/deny
 * decision.
 *
 * The comparison is made between the two base64url signature strings rather than
 * their decoded bytes, and uses `timingSafeEqual`. That is deliberately stricter
 * than a byte-level compare: base64url leaves two unused bits in the 43rd character
 * of a 32-byte value, so several distinct token strings decode to the same 32 bytes.
 * Comparing the canonical strings keeps exactly one accepted spelling per signature.
 * The length check that precedes the comparison only reveals a length that is fixed
 * by the format and therefore already public.
 *
 * @throws {Error} if `secret` is shorter than {@link MIN_SECRET_LENGTH} characters.
 * This is intentionally not converted into `false`: a weak secret is a
 * misconfiguration, not a failed verification.
 */
export function verifyCsrfToken(
  token: string,
  sessionId: string,
  secret: string
): boolean {
  assertUsableSecret(secret);

  if (typeof token !== 'string' || typeof sessionId !== 'string' || sessionId.length === 0) {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }

  const [nonce, signature] = parts;
  if (!BASE64URL_32_BYTE.test(nonce) || !BASE64URL_32_BYTE.test(signature)) {
    return false;
  }

  const expected = Buffer.from(sign(nonce, sessionId, secret), 'utf8');
  const provided = Buffer.from(signature, 'utf8');

  if (expected.length !== provided.length) {
    return false;
  }

  return timingSafeEqual(provided, expected);
}
