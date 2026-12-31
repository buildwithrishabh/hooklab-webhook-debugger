import { describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from '../../src/middleware/rateLimit.js';

function createMockRes() {
  const headers = {};
  const res = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(name, value) {
      headers[name] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

describe('createRateLimiter', () => {
  it('allows requests under limit and sets X-RateLimit headers', async () => {
    const store = new Map();
    const mockRedis = {
      status: 'ready',
      incr: vi.fn(async (key) => {
        const next = (store.get(key) ?? 0) + 1;
        store.set(key, next);
        return next;
      }),
      expire: vi.fn(async () => 1),
      ttl: vi.fn(async () => 45),
    };

    const limiter = createRateLimiter({
      prefix: 'test',
      windowSeconds: 60,
      maxRequests: 2,
      getClient: () => mockRedis,
    });

    const req = { ip: '127.0.0.1', id: 'req-1' };
    const res1 = createMockRes();
    const next1 = vi.fn();
    await limiter(req, res1, next1);
    expect(next1).toHaveBeenCalledTimes(1);
    expect(res1.headers['X-RateLimit-Limit']).toBe('2');
    expect(res1.headers['X-RateLimit-Remaining']).toBe('1');
    expect(mockRedis.expire).toHaveBeenCalledWith('ratelimit:test:127.0.0.1', 60);

    const res2 = createMockRes();
    const next2 = vi.fn();
    await limiter(req, res2, next2);
    expect(next2).toHaveBeenCalledTimes(1);
    expect(res2.headers['X-RateLimit-Remaining']).toBe('0');

    // Third request exceeds limit -> 429 with Retry-After
    const res3 = createMockRes();
    const next3 = vi.fn();
    await limiter(req, res3, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
    expect(res3.headers['Retry-After']).toBe('45');
    expect(res3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(res3.body.requestId).toBe('req-1');
  });

  it('fails soft when Redis is not ready', async () => {
    const limiter = createRateLimiter({
      prefix: 'offline',
      maxRequests: 1,
      getClient: () => ({ status: 'wait' }),
    });

    const next = vi.fn();
    await limiter({ ip: '1.2.3.4' }, createMockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('fails soft when Redis throws an error', async () => {
    const limiter = createRateLimiter({
      prefix: 'error',
      maxRequests: 1,
      getClient: () => ({
        status: 'ready',
        incr: async () => {
          throw new Error('Redis connection reset');
        },
      }),
    });

    const next = vi.fn();
    await limiter({ ip: '1.2.3.4' }, createMockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
