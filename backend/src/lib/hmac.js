import crypto from 'node:crypto';
import { decryptSecret } from './crypto.js';

function readHeaderCaseInsensitive(headers, name) {
  if (!headers || !name) return null;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(value)) return value[0] ?? null;
      return typeof value === 'string' ? value : value != null ? String(value) : null;
    }
  }
  return null;
}

function normalizeSignatureHeader(rawHeader) {
  const trimmed = rawHeader.trim();
  const match = /^sha256=([0-9a-fA-F]+)$/.exec(trimmed);
  return (match ? match[1] : trimmed).toLowerCase();
}

export function computeHmacSha256(rawBody, secret) {
  const bodyBuffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(rawBody ?? '', 'utf8');
  return crypto.createHmac('sha256', secret).update(bodyBuffer).digest('hex');
}

export function verifyWebhookSignature({
  rawBodyBuffer,
  rawBody,
  headers,
  signatureConfig,
  encryptionKey,
}) {
  if (!signatureConfig?.enabled) {
    return { status: 'not_configured', message: null };
  }

  const headerName = (signatureConfig.headerName || 'x-webhook-signature').toLowerCase();
  const rawHeader = readHeaderCaseInsensitive(headers, headerName);

  if (!rawHeader || !rawHeader.trim()) {
    return {
      status: 'missing',
      message: `Missing signature header "${headerName}"`,
    };
  }

  if (!signatureConfig.secretEncrypted) {
    return {
      status: 'invalid',
      message: 'Endpoint signing secret is unavailable',
    };
  }

  let secret;
  try {
    secret = decryptSecret(signatureConfig.secretEncrypted, encryptionKey);
  } catch {
    return {
      status: 'invalid',
      message: 'Failed to decrypt endpoint signing secret',
    };
  }

  const providedHex = normalizeSignatureHeader(rawHeader);
  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return {
      status: 'invalid',
      message: `Invalid signature format in "${headerName}"`,
    };
  }

  const expectedHex = computeHmacSha256(rawBodyBuffer ?? rawBody ?? '', secret);
  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  const isMatch =
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf);

  return isMatch
    ? { status: 'valid', message: `HMAC-SHA256 signature verified via "${headerName}"` }
    : { status: 'invalid', message: `HMAC-SHA256 signature mismatch in "${headerName}"` };
}
