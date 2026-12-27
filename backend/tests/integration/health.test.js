import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

const testEnv = {
  CORS_ORIGIN: ['http://localhost:5173'],
  STANDARD_BODY_LIMIT: '100kb',
};

function makeApp({ mongoStatus = 'up', redisStatus = 'up' } = {}) {
  return createApp({
    env: testEnv,
    logger: null,
    checkMongo: async () => ({ status: mongoStatus }),
    checkRedis: async () => ({ status: redisStatus }),
  });
}

describe('Phase 0 HTTP foundation', () => {
  it('GET /health/live returns 200 with requestId and security headers', async () => {
    const app = makeApp();
    const res = await request(app).get('/health/live');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
    expect(res.headers['x-request-id']).toMatch(/^req_[a-f0-9]{32}$/);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('reuses a valid incoming x-request-id header', async () => {
    const app = makeApp();
    const res = await request(app)
      .get('/health/live')
      .set('x-request-id', 'trace_12345678');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('trace_12345678');
  });

  it('GET /health/ready returns 200 when MongoDB and Redis are up', async () => {
    const app = makeApp({ mongoStatus: 'up', redisStatus: 'up' });
    const res = await request(app).get('/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks.mongodb.status).toBe('up');
    expect(res.body.data.checks.redis.status).toBe('up');
  });

  it('GET /health/ready returns 503 when Redis or MongoDB is down', async () => {
    const app = makeApp({ mongoStatus: 'up', redisStatus: 'down' });
    const res = await request(app).get('/health/ready');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.checks.redis.status).toBe('down');
  });

  it('GET /api/v1 returns Phase 0 info envelope', async () => {
    const app = makeApp();
    const res = await request(app).get('/api/v1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        name: 'HookLab API',
        version: 'v1',
        status: 'phase-3-ready',
      },
    });
  });

  it('returns standardized 404 error envelope for unknown routes', async () => {
    const app = makeApp();
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('allows configured CORS origin and blocks unknown origins', async () => {
    const app = makeApp();

    const allowed = await request(app)
      .get('/api/v1')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173'
    );

    const blocked = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_FORBIDDEN');
  });
});
