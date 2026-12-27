import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generateSigningSecret,
  getSecretHint,
  hashToken,
} from '../../src/lib/crypto.js';
import { generateEndpointSlug } from '../../src/lib/slug.js';

const KEY = '0123456789abcdef'.repeat(4);

describe('crypto & slug helpers', () => {
  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const secret = generateSigningSecret();
    const encrypted = encryptSecret(secret, KEY);

    expect(secret).toMatch(/^whsec_[a-f0-9]{48}$/);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted, KEY)).toBe(secret);
    expect(getSecretHint(secret)).toBe(`…${secret.slice(-4)}`);
  });

  it('rejects tampered ciphertext', () => {
    const encrypted = encryptSecret('whsec_supersecret', KEY);
    const [iv, tag, cipher] = encrypted.split(':');
    const tampered = `${iv}:${tag}:${cipher.slice(0, -1)}${cipher.endsWith('0') ? '1' : '0'}`;

    expect(() => decryptSecret(tampered, KEY)).toThrow();
  });

  it('hashes opaque tokens deterministically with SHA-256', () => {
    const raw = generateOpaqueToken(32);
    expect(raw).toHaveLength(64);
    expect(hashToken(raw)).toBe(hashToken(raw));
    expect(hashToken(raw)).not.toBe(raw);
  });

  it('generates URL-safe ep_ slugs', () => {
    const slug = generateEndpointSlug();
    expect(slug).toMatch(/^ep_[a-f0-9]{12}$/);
  });
});
