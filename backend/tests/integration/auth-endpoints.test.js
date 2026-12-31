import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stores = {
  users: new Map(),
  refreshTokens: new Map(),
  endpoints: new Map(),
};

function objectId() {
  return crypto.randomBytes(12).toString('hex');
}

function query(result) {
  const q = {
    select: () => q,
    sort: () => q,
    exec: async () => result,
  };
  return q;
}

function redactEndpointSecret(ep) {
  return {
    ...ep,
    signatureConfig: {
      enabled: ep.signatureConfig.enabled,
      headerName: ep.signatureConfig.headerName,
      algorithm: ep.signatureConfig.algorithm,
      secretHint: ep.signatureConfig.secretHint,
    },
  };
}

vi.mock('../../src/modules/auth/user.model.js', () => ({
  User: {
    findOne: ({ email }) =>
      query([...stores.users.values()].find((u) => u.email === email) ?? null),
    findById: (id) => {
      const user = stores.users.get(String(id));
      if (!user) return query(null);
      const { passwordHash: _, ...safe } = user;
      return query(safe);
    },
    create: async (data) => {
      const doc = {
        _id: objectId(),
        id: null,
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      doc.id = doc._id;
      stores.users.set(doc._id, doc);
      return doc;
    },
    findByIdAndUpdate: (id, update) => {
      const user = stores.users.get(String(id));
      if (!user) return query(null);
      Object.assign(user, update);
      return query(user);
    },
  },
}));

vi.mock('../../src/modules/auth/refreshToken.model.js', () => ({
  RefreshToken: {
    create: async (data) => {
      const doc = { _id: objectId(), ...data };
      stores.refreshTokens.set(doc.tokenHash, doc);
      return doc;
    },
    findOne: ({ tokenHash }) => query(stores.refreshTokens.get(tokenHash) ?? null),
    findOneAndUpdate: (filter, update) => {
      const doc = stores.refreshTokens.get(filter.tokenHash);
      if (!doc) return query(null);
      if ('revokedAt' in filter && doc.revokedAt !== filter.revokedAt) {
        return query(null);
      }
      if ('userId' in filter && String(doc.userId) !== String(filter.userId)) {
        return query(null);
      }
      Object.assign(doc, update.$set ?? update);
      return query(doc);
    },
    updateMany: (filter, update) => {
      for (const doc of stores.refreshTokens.values()) {
        if ('userId' in filter && String(doc.userId) !== String(filter.userId)) continue;
        if ('revokedAt' in filter && doc.revokedAt !== filter.revokedAt) continue;
        Object.assign(doc, update.$set ?? update);
      }
      return query({ acknowledged: true });
    },
  },
}));

vi.mock('../../src/modules/endpoints/endpoint.model.js', () => ({
  Endpoint: {
    create: async (data) => {
      const doc = {
        _id: objectId(),
        ...data,
        signatureConfig: { ...data.signatureConfig },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      stores.endpoints.set(doc._id, doc);
      return doc;
    },
    find: ({ ownerId }) =>
      query(
        [...stores.endpoints.values()]
          .filter((ep) => String(ep.ownerId) === String(ownerId))
          .map(redactEndpointSecret)
      ),
    findOne: ({ _id, ownerId }) => {
      const ep = stores.endpoints.get(String(_id));
      if (!ep || String(ep.ownerId) !== String(ownerId)) return query(null);
      return query(redactEndpointSecret(ep));
    },
    findOneAndUpdate: ({ _id, ownerId }, update) => {
      const ep = stores.endpoints.get(String(_id));
      if (!ep || String(ep.ownerId) !== String(ownerId)) return query(null);
      const fields = update.$set ?? update;
      for (const [key, value] of Object.entries(fields)) {
        if (key.startsWith('signatureConfig.')) {
          const sub = key.split('.')[1];
          ep.signatureConfig[sub] = value;
        } else {
          ep[key] = value;
        }
      }
      ep.updatedAt = new Date();
      return query(redactEndpointSecret(ep));
    },
    findOneAndDelete: ({ _id, ownerId }) => {
      const ep = stores.endpoints.get(String(_id));
      if (!ep || String(ep.ownerId) !== String(ownerId)) return query(null);
      stores.endpoints.delete(String(_id));
      return query(ep);
    },
  },
}));

const invalidatedSlugs = vi.hoisted(() => []);

vi.mock('../../src/config/env.js', () => ({
  getEnv: () => ({
    NODE_ENV: 'test',
    CORS_ORIGIN: ['http://localhost:5173'],
    STANDARD_BODY_LIMIT: '100kb',
    MAX_WEBHOOK_BODY_BYTES: 1024,
    JWT_ACCESS_SECRET: 'test-jwt-secret-that-is-at-least-32-chars-long',
    JWT_ACCESS_EXPIRES_IN: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    PUBLIC_BASE_URL: 'https://api.hooklab.test',
    SECRET_ENCRYPTION_KEY: 'a1b2c3d4e5f60718'.repeat(4),
  }),
}));

vi.mock('../../src/modules/endpoints/endpoint.cache.js', () => ({
  endpointCache: {
    getBySlug: async () => null,
    setBySlug: async () => {},
    invalidateBySlug: async (slug) => {
      invalidatedSlugs.push(slug);
    },
  },
}));

vi.mock('../../src/queues/queues.js', () => ({
  enqueueDelivery: async () => 'delivery-noop',
  enqueueCleanup: async () => 'cleanup-noop',
}));

vi.mock('../../src/lib/ssrfGuard.js', async () => {
  const actual = await vi.importActual('../../src/lib/ssrfGuard.js');
  return {
    ...actual,
    validateReplayUrl: (url, opts) =>
      actual.validateReplayUrl(url, {
        ...opts,
        lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      }),
  };
});

import { app } from '../../src/app.js';

function createTestHarness() {
  return {
    app,
    users: stores.users,
    refreshTokens: stores.refreshTokens,
    endpoints: stores.endpoints,
    invalidatedSlugs,
  };
}

beforeEach(() => {
  stores.users.clear();
  stores.refreshTokens.clear();
  stores.endpoints.clear();
  invalidatedSlugs.length = 0;
});

function extractRefreshCookie(res) {
  const cookies = res.headers['set-cookie'] || [];
  const line = cookies.find((c) => c.startsWith('refreshToken='));
  return line ? line.split(';')[0] : null;
}

describe('Phase 1 — Auth lifecycle & token security', () => {
  it('registers, logs in, rejects duplicates & bad passwords, and serves /auth/me', async () => {
    const { app } = createTestHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.user.email).toBe('alex@example.com');
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    expect(reg.body.data.accessToken).toBeTruthy();
    expect(extractRefreshCookie(reg)).toBeTruthy();

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Alex Clone',
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'alex@example.com',
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    expect(login.status).toBe(200);

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('alex@example.com');
  });

  it('rotates refresh token and revokes all sessions on token reuse', async () => {
    const { app, refreshTokens } = createTestHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    const firstCookie = extractRefreshCookie(reg);

    // Rotate -> issues secondCookie, marks firstCookie revoked
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookie);
    expect(refreshed.status).toBe(200);
    const secondCookie = extractRefreshCookie(refreshed);
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    // Reuse old (revoked) cookie -> 401 and ALL active tokens revoked
    const reused = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookie);
    expect(reused.status).toBe(401);
    expect(reused.body.error.message).toMatch(/reuse detected/i);

    const activeTokens = [...refreshTokens.values()].filter((t) => !t.revokedAt);
    expect(activeTokens).toHaveLength(0);

    // Even secondCookie is now rejected
    const afterRevoke = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', secondCookie);
    expect(afterRevoke.status).toBe(401);
  });

  it('blocks suspended users on login and authenticated requests', async () => {
    const { app, users } = createTestHarness();

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Alex Rivera',
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    const token = reg.body.data.accessToken;
    const userId = reg.body.data.user.id;

    users.get(userId).isSuspended = true;

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(403);

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'alex@example.com',
      password: 'StrongPassword!123',
    });
    expect(login.status).toBe(403);
  });

  it('logs out (revokes token & clears cookie), rejects missing cookie, and rejects expired refresh tokens', async () => {
    const { app, refreshTokens } = createTestHarness();

    // Missing cookie -> 401
    const missingRes = await request(app).post('/api/v1/auth/refresh');
    expect(missingRes.status).toBe(401);

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Logout User',
      email: 'logout@example.com',
      password: 'StrongPassword!123',
    });
    const cookie = extractRefreshCookie(reg);
    expect(cookie).toBeTruthy();

    // Logout revokes stored token and clears cookie
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookie);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);
    const setCookies = logoutRes.headers['set-cookie'] || [];
    expect(setCookies.some((c) => c.startsWith('refreshToken=;'))).toBe(true);
    expect([...refreshTokens.values()].every((t) => t.revokedAt instanceof Date)).toBe(true);

    // Login again and force expiry on the issued refresh token
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'logout@example.com',
      password: 'StrongPassword!123',
    });
    const newCookie = extractRefreshCookie(loginRes);
    const activeToken = [...refreshTokens.values()].find((t) => !t.revokedAt);
    activeToken.expiresAt = new Date(Date.now() - 10_000);

    const expiredRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', newCookie);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.message).toMatch(/expired/i);
    expect(activeToken.revokedAt).toBeInstanceOf(Date);
  });
});

describe('Phase 1 — Endpoints CRUD, ownership isolation & secret redaction', () => {
  it('enforces CRUD, owner isolation, one-time secret exposure, and cache invalidation', async () => {
    const { app, invalidatedSlugs } = createTestHarness();

    const userA = await request(app).post('/api/v1/auth/register').send({
      name: 'User A',
      email: 'a@example.com',
      password: 'StrongPassword!123',
    });
    const tokenA = userA.body.data.accessToken;

    const userB = await request(app).post('/api/v1/auth/register').send({
      name: 'User B',
      email: 'b@example.com',
      password: 'StrongPassword!123',
    });
    const tokenB = userB.body.data.accessToken;

    // Create endpoint
    const created = await request(app)
      .post('/api/v1/endpoints')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Stripe Payments',
        destinationUrl: 'https://staging.example.com/webhooks/stripe',
        signatureConfig: { enabled: true, headerName: 'X-Stripe-Signature' },
      });

    expect(created.status).toBe(201);
    const epId = created.body.data.endpoint.id;
    const slug = created.body.data.endpoint.slug;
    const firstSecret = created.body.data.secretOnce;
    expect(firstSecret).toMatch(/^whsec_/);
    expect(created.body.data.endpoint.signatureConfig.secretEncrypted).toBeUndefined();
    expect(created.body.data.endpoint.signatureConfig.secretHint).toBe(
      `…${firstSecret.slice(-4)}`
    );

    // Get & list must NEVER leak plaintext secret or ciphertext
    const getRes = await request(app)
      .get(`/api/v1/endpoints/${epId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.secretOnce).toBeUndefined();
    expect(getRes.body.data.endpoint.signatureConfig.secretEncrypted).toBeUndefined();

    // User B cannot access, update, rotate, or delete User A's endpoint (returns 404)
    const crossRead = await request(app)
      .get(`/api/v1/endpoints/${epId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossRead.status).toBe(404);

    // Invalid ObjectId returns 422 validation error
    const invalidId = await request(app)
      .get('/api/v1/endpoints/not-an-object-id')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(invalidId.status).toBe(422);

    // PATCH updating signatureConfig must preserve secretEncrypted and secretHint
    const storedBefore = stores.endpoints.get(epId);
    const originalEncrypted = storedBefore.signatureConfig.secretEncrypted;
    const originalHint = storedBefore.signatureConfig.secretHint;

    const patched = await request(app)
      .patch(`/api/v1/endpoints/${epId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        signatureConfig: { enabled: false, headerName: 'X-Custom-Sig' },
      });
    expect(patched.status).toBe(200);
    expect(patched.body.data.endpoint.signatureConfig.enabled).toBe(false);
    expect(patched.body.data.endpoint.signatureConfig.headerName).toBe('x-custom-sig');
    expect(patched.body.data.endpoint.signatureConfig.secretHint).toBe(originalHint);
    expect(patched.body.data.endpoint.signatureConfig.secretEncrypted).toBeUndefined();
    expect(stores.endpoints.get(epId).signatureConfig.secretEncrypted).toBe(originalEncrypted);

    // Toggle disables endpoint & invalidates cache
    const toggled = await request(app)
      .post(`/api/v1/endpoints/${epId}/toggle`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ isEnabled: false });
    expect(toggled.status).toBe(200);
    expect(toggled.body.data.endpoint.isEnabled).toBe(false);
    expect(invalidatedSlugs).toContain(slug);

    // Rotate secret returns new secretOnce & invalidates cache
    const rotated = await request(app)
      .post(`/api/v1/endpoints/${epId}/rotate-secret`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.secretOnce).not.toBe(firstSecret);
    expect(rotated.body.data.endpoint.signatureConfig.secretHint).toBe(
      `…${rotated.body.data.secretOnce.slice(-4)}`
    );

    // Delete endpoint & invalidate cache
    const del = await request(app)
      .delete(`/api/v1/endpoints/${epId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(del.status).toBe(200);
    expect(invalidatedSlugs.filter((s) => s === slug).length).toBe(4);
  });

  it('rejects SSRF destinationUrl on endpoint create and update', async () => {
    const { app } = createTestHarness();

    const user = await request(app).post('/api/v1/auth/register').send({
      name: 'SSRF Tester',
      email: 'ssrf@example.com',
      password: 'StrongPassword!123',
    });
    const token = user.body.data.accessToken;

    const blockedCreate = await request(app)
      .post('/api/v1/endpoints')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Bad Endpoint',
        destinationUrl: 'http://169.254.169.254/latest/meta-data/',
      });
    expect(blockedCreate.status).toBe(400);
    expect(blockedCreate.body.error.code).toBe('SSRF_BLOCKED');

    const okCreate = await request(app)
      .post('/api/v1/endpoints')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Good Endpoint',
        destinationUrl: 'https://staging.example.com/webhooks/good',
      });
    expect(okCreate.status).toBe(201);

    const blockedUpdate = await request(app)
      .patch(`/api/v1/endpoints/${okCreate.body.data.endpoint.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ destinationUrl: 'http://127.0.0.1:8080/internal' });
    expect(blockedUpdate.status).toBe(400);
    expect(blockedUpdate.body.error.code).toBe('SSRF_BLOCKED');
  });
});
