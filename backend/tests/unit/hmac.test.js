import { describe, expect, it } from 'vitest';
import { encryptSecret } from '../../src/lib/crypto.js';
import { computeHmacSha256, verifyWebhookSignature } from '../../src/lib/hmac.js';

const ENC_KEY = 'a1b2c3d4e5f60718'.repeat(4);
const SECRET = 'whsec_test_signing_secret_123456';
const ENCRYPTED = encryptSecret(SECRET, ENC_KEY);

describe('verifyWebhookSignature', () => {
  it('returns not_configured when signature verification is disabled', () => {
    const result = verifyWebhookSignature({
      rawBody: '{"ok":true}',
      headers: {},
      signatureConfig: { enabled: false },
      encryptionKey: ENC_KEY,
    });
    expect(result.status).toBe('not_configured');
  });

  it('returns missing when configured header is absent', () => {
    const result = verifyWebhookSignature({
      rawBody: '{"ok":true}',
      headers: {},
      signatureConfig: {
        enabled: true,
        headerName: 'x-webhook-signature',
        secretEncrypted: ENCRYPTED,
      },
      encryptionKey: ENC_KEY,
    });
    expect(result.status).toBe('missing');
  });

  it('verifies valid raw hex and sha256= prefixed signatures over raw bytes', () => {
    const body = '{"event":"invoice.paid","amount":100}';
    const digest = computeHmacSha256(body, SECRET);

    const rawResult = verifyWebhookSignature({
      rawBodyBuffer: Buffer.from(body, 'utf8'),
      rawBody: body,
      headers: { 'x-webhook-signature': digest },
      signatureConfig: {
        enabled: true,
        headerName: 'X-Webhook-Signature',
        secretEncrypted: ENCRYPTED,
      },
      encryptionKey: ENC_KEY,
    });
    expect(rawResult.status).toBe('valid');

    const prefixedResult = verifyWebhookSignature({
      rawBody: body,
      headers: { 'x-webhook-signature': `sha256=${digest}` },
      signatureConfig: {
        enabled: true,
        headerName: 'x-webhook-signature',
        secretEncrypted: ENCRYPTED,
      },
      encryptionKey: ENC_KEY,
    });
    expect(prefixedResult.status).toBe('valid');
  });

  it('returns invalid for mismatched or malformed signatures', () => {
    const body = '{"event":"invoice.paid"}';
    const wrongDigest = computeHmacSha256('{"event":"tampered"}', SECRET);

    const mismatch = verifyWebhookSignature({
      rawBody: body,
      headers: { 'x-webhook-signature': wrongDigest },
      signatureConfig: {
        enabled: true,
        headerName: 'x-webhook-signature',
        secretEncrypted: ENCRYPTED,
      },
      encryptionKey: ENC_KEY,
    });
    expect(mismatch.status).toBe('invalid');

    const malformed = verifyWebhookSignature({
      rawBody: body,
      headers: { 'x-webhook-signature': 'not-hex' },
      signatureConfig: {
        enabled: true,
        headerName: 'x-webhook-signature',
        secretEncrypted: ENCRYPTED,
      },
      encryptionKey: ENC_KEY,
    });
    expect(malformed.status).toBe('invalid');
  });
});
