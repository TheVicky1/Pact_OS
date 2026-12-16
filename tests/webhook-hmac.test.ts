import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { signWebhookPayload, verifyWebhookSignature } from '../src/lib/security/webhook-hmac';

describe('Webhook HMAC-SHA256 Signer & Verifier (webhook-hmac.ts)', () => {
    const secret = 'whsec_test_secret_key';
    const payload = '{"event":"commitment.created","amount_cents":2500}';

    it('signs payload with sha256= prefix and lowercase hex', () => {
        const sig = signWebhookPayload(payload, secret);
        assert.match(sig, /^sha256=[0-9a-f]{64}$/);
        assert.strictEqual(sig, signWebhookPayload(payload, secret));
    });

    it('verifies valid prefixed, unprefixed, and uppercase hex signatures', () => {
        const sig = signWebhookPayload(payload, secret);
        const rawHex = sig.slice('sha256='.length);
        assert.strictEqual(verifyWebhookSignature(payload, secret, sig), true);
        assert.strictEqual(verifyWebhookSignature(payload, secret, rawHex), true);
        assert.strictEqual(
            verifyWebhookSignature(payload, secret, `sha256=${rawHex.toUpperCase()}`),
            true
        );
    });

    it('rejects tampered payloads, wrong secrets, malformed hex, and wrong lengths', () => {
        const sig = signWebhookPayload(payload, secret);
        assert.strictEqual(verifyWebhookSignature(`${payload} `, secret, sig), false);
        assert.strictEqual(verifyWebhookSignature(payload, 'wrong-secret', sig), false);
        assert.strictEqual(verifyWebhookSignature(payload, secret, ''), false);
        assert.strictEqual(verifyWebhookSignature(payload, secret, 'sha256=deadbeef'), false);
        assert.strictEqual(
            verifyWebhookSignature(payload, secret, `sha256=${'z'.repeat(64)}`),
            false
        );
    });

    it('throws TypeError for non-string arguments and RangeError for empty secret', () => {
        assert.throws(() => signWebhookPayload(123 as unknown as string, secret), TypeError);
        assert.throws(() => signWebhookPayload(payload, null as unknown as string), TypeError);
        assert.throws(() => signWebhookPayload(payload, ''), RangeError);

        assert.throws(
            () => verifyWebhookSignature(123 as unknown as string, secret, 'sha256=aa'),
            TypeError
        );
        assert.throws(
            () => verifyWebhookSignature(payload, 123 as unknown as string, 'sha256=aa'),
            TypeError
        );
        assert.throws(
            () => verifyWebhookSignature(payload, secret, null as unknown as string),
            TypeError
        );
        assert.throws(() => verifyWebhookSignature(payload, '', 'sha256=aa'), RangeError);
    });
});
