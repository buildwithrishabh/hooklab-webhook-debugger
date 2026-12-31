import { describe, expect, it } from 'vitest';
import { isBlockedIp, validateReplayUrl } from '../../src/lib/ssrfGuard.js';

describe('ssrfGuard', () => {
  it('blocks private, loopback, link-local, CGNAT, and metadata IP ranges', () => {
    expect(isBlockedIp('127.0.0.1')).toBe(true);
    expect(isBlockedIp('10.0.0.5')).toBe(true);
    expect(isBlockedIp('100.64.0.1')).toBe(true);
    expect(isBlockedIp('100.127.255.254')).toBe(true);
    expect(isBlockedIp('172.16.0.1')).toBe(true);
    expect(isBlockedIp('192.168.1.10')).toBe(true);
    expect(isBlockedIp('169.254.169.254')).toBe(true);
    expect(isBlockedIp('0.0.0.0')).toBe(true);
    expect(isBlockedIp('::')).toBe(true);
    expect(isBlockedIp('::1')).toBe(true);
    expect(isBlockedIp('fc00::1')).toBe(true);
    expect(isBlockedIp('fe80::1')).toBe(true);
    expect(isBlockedIp('::ffff:127.0.0.1')).toBe(true);

    expect(isBlockedIp('100.63.255.255')).toBe(false);
    expect(isBlockedIp('100.128.0.1')).toBe(false);
    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('1.1.1.1')).toBe(false);
  });

  it('rejects non-http protocols, embedded credentials, localhost subdomains, and [::1] by default', async () => {
    await expect(validateReplayUrl('file:///etc/passwd')).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      statusCode: 400,
    });
    await expect(
      validateReplayUrl('https://user:pass@example.com/hook')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(
      validateReplayUrl('http://localhost:3000/hook')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(
      validateReplayUrl('http://sub.localhost:3000/hook')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(
      validateReplayUrl('http://[::1]:3000/hook')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(
      validateReplayUrl('http://100.64.0.10/hook')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(
      validateReplayUrl('http://169.254.169.254/latest/meta-data/')
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
  });

  it('validates DNS resolution, rejects mixed/empty/failing records, and allows public targets', async () => {
    const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    const privateLookup = async () => [{ address: '10.0.0.8', family: 4 }];
    const mixedLookup = async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ];
    const emptyLookup = async () => [];
    const failingLookup = async () => {
      throw new Error('ENOTFOUND');
    };

    const ok = await validateReplayUrl('https://hooks.example.com/receive', {
      lookup: publicLookup,
    });
    expect(ok).toBe('https://hooks.example.com/receive');

    await expect(
      validateReplayUrl('https://evil.example.com/receive', {
        lookup: privateLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

    await expect(
      validateReplayUrl('https://mixed.example.com/receive', {
        lookup: mixedLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

    await expect(
      validateReplayUrl('https://empty.example.com/receive', {
        lookup: emptyLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });

    await expect(
      validateReplayUrl('https://missing.example.com/receive', {
        lookup: failingLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
  });

  it('allows localhost when allowLocalTargets is true', async () => {
    const ok = await validateReplayUrl('http://localhost:3000/hook', {
      allowLocalTargets: true,
    });
    expect(ok).toBe('http://localhost:3000/hook');
  });
});
