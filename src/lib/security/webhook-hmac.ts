import { createHmac, timingSafeEqual } from 'node:crypto';

const SHA256_PREFIX = 'sha256=';
const HEX_SHA256_RE = /^[0-9a-fA-F]{64}$/;

/**
 * Signs a webhook payload with HMAC-SHA256 and returns `"sha256=<lowercase-hex>"`.
 */
export function signWebhookPayload(payload: string, secret: string): string {
    if (typeof payload !== 'string') {
        throw new TypeError('payload must be a string');
    }
    if (typeof secret !== 'string') {
        throw new TypeError('secret must be a string');
    }
    if (secret.length === 0) {
        throw new RangeError('secret must not be empty');
    }

    const digest = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
    return `${SHA256_PREFIX}${digest}`;
}

/**
 * Verifies a webhook signature in constant time using `timingSafeEqual`.
 * Accepts `"sha256=<hex>"` or raw `<hex>` (case-insensitive).
 */
export function verifyWebhookSignature(
    payload: string,
    secret: string,
    signatureHeader: string
): boolean {
    if (typeof payload !== 'string') {
        throw new TypeError('payload must be a string');
    }
    if (typeof secret !== 'string') {
        throw new TypeError('secret must be a string');
    }
    if (typeof signatureHeader !== 'string') {
        throw new TypeError('signatureHeader must be a string');
    }
    if (secret.length === 0) {
        throw new RangeError('secret must not be empty');
    }

    const hexPart = signatureHeader.startsWith(SHA256_PREFIX)
        ? signatureHeader.slice(SHA256_PREFIX.length)
        : signatureHeader;

    if (!HEX_SHA256_RE.test(hexPart)) {
        return false;
    }

    const actual = Buffer.from(hexPart, 'hex');
    const expected = createHmac('sha256', secret).update(payload, 'utf8').digest();

    if (actual.length !== expected.length) {
        return false;
    }

    return timingSafeEqual(actual, expected);
}
