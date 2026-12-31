import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stores = {
  users: new Map(),
  refreshTokens: new Map(),
  endpoints: new Map(),
  events: new Map(),
  deliveries: new Map(),
};

const healthState = {
  mongo: { status: 'up', latencyMs: 2 },
  redis: { status: 'up', latencyMs: 1 },
  queues: {
    'webhook-delivery': { waiting: 1, active: 0, delayed: 0, failed: 2, completed: 10 },
    'event-cleanup': { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 3 },
  },
  queuesError: null,
};

function objectId() {
  return crypto.randomBytes(12).toString('hex');
}

function query(result) {
  const q = {
    select: () => q,
    sort: () => q,
    skip: () => q,
    limit: () => q,
    exec: async () => result,
  };
  return q;
}

function matchUserFilter(user, filter = {}) {
  if (typeof filter.isSuspended === 'boolean' && user.isSuspended !== filter.isSuspended) {
    return false;
  }
  if (filter.$or) {
    const matched = filter.$or.some((cond) => {
      if (cond.name instanceof RegExp && cond.name.test(user.name)) return true;
      if (cond.email instanceof RegExp && cond.email.test(user.email)) return true;
      return false;
    });
    if (!matched) return false;
  }
  return true;
}

function stripPassword(user) {
  const { passwordHash: _, ...safe } = user;
  return safe;
}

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

vi.mock('../../src/config/mongo.js', () => ({
  pingMongo: async () => healthState.mongo,
}));

vi.mock('../../src/config/redis.js', () => ({
  pingRedis: async () => healthState.redis,
}));

vi.mock('../../src/queues/queues.js', () => ({
  DELIVERY_QUEUE_NAME: 'webhook-delivery',
  CLEANUP_QUEUE_NAME: 'event-cleanup',
  getQueueStats: async () => {
    if (healthState.queuesError) throw healthState.queuesError;
    return healthState.queues;
  },
}));

vi.mock('../../src/modules/auth/user.model.js', () => ({
  User: {
    findById: (id) => {
      const user = stores.users.get(String(id));
      return query(user ? stripPassword(user) : null);
    },
    find: (filter = {}) => {
      let rows = [...stores.users.values()]
        .filter((u) => matchUserFilter(u, filter))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(stripPassword);
      let start = 0;
      let end = rows.length;
      const q = {
        select: () => q,
        sort: () => q,
        skip: (n) => {
          start = n;
          return q;
        },
        limit: (n) => {
          end = start + n;
          return q;
        },
        exec: async () => rows.slice(start, end),
      };
      return q;
    },
    countDocuments: (filter = {}) =>
      query([...stores.users.values()].filter((u) => matchUserFilter(u, filter)).length),
    findByIdAndUpdate: (id, update) => {
      const user = stores.users.get(String(id));
      if (!user) return query(null);
      if (update?.$set) Object.assign(user, update.$set);
      return query(stripPassword(user));
    },
  },
}));

vi.mock('../../src/modules/auth/refreshToken.model.js', () => ({
  RefreshToken: {
    updateMany: ({ userId }, update) => {
      for (const doc of stores.refreshTokens.values()) {
        if (String(doc.userId) === String(userId) && !doc.revokedAt) {
          if (update?.$set) Object.assign(doc, update.$set);
        }
      }
      return query({ acknowledged: true });
    },
  },
}));

vi.mock('../../src/modules/endpoints/endpoint.model.js', () => ({
  Endpoint: {
    countDocuments: () => query(stores.endpoints.size),
  },
}));

vi.mock('../../src/modules/events/webhookEvent.model.js', () => ({
  WebhookEvent: {
    countDocuments: (filter = {}) => {
      const rows = [...stores.events.values()];
      if (filter.receivedAt?.$gte) {
        return query(rows.filter((e) => e.receivedAt >= filter.receivedAt.$gte).length);
      }
      return query(rows.length);
    },
  },
}));

vi.mock('../../src/modules/deliveries/delivery.model.js', () => ({
  Delivery: {
    countDocuments: (filter = {}) => {
      const rows = [...stores.deliveries.values()];
      if (filter.createdAt?.$gte) {
        return query(rows.filter((d) => d.createdAt >= filter.createdAt.$gte).length);
      }
      if (filter.status) {
        return query(rows.filter((d) => d.status === filter.status).length);
      }
      return query(rows.length);
    },
  },
}));

import { app } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { signAccessToken } from '../../src/lib/jwt.js';

function seedUser({ name, email, role = 'user', isSuspended = false, createdAt = new Date() }) {
  const _id = objectId();
  const user = {
    _id,
    id: _id,
    name,
    email,
    passwordHash: 'hashed-secret-should-never-leak',
    role,
    isSuspended,
    suspendedReason: null,
    suspendedAt: null,
    lastLoginAt: null,
    createdAt,
    updatedAt: createdAt,
  };
  stores.users.set(_id, user);
  return user;
}

function makeAuthHeader(user) {
  const token = signAccessToken(user, getEnv().JWT_ACCESS_SECRET, '15m');
  return `Bearer ${token}`;
}

describe('Admin API (/api/v1/admin)', () => {
  let adminUser;
  let regularUser;
  let adminAuth;
  let userAuth;

  beforeEach(() => {
    stores.users.clear();
    stores.refreshTokens.clear();
    stores.endpoints.clear();
    stores.events.clear();
    stores.deliveries.clear();

    healthState.mongo = { status: 'up', latencyMs: 2 };
    healthState.redis = { status: 'up', latencyMs: 1 };
    healthState.queuesError = null;

    adminUser = seedUser({
      name: 'Admin One',
      email: 'admin@hooklab.dev',
      role: 'admin',
      createdAt: new Date(Date.now() - 10_000),
    });
    regularUser = seedUser({
      name: 'Alice Dev',
      email: 'alice@example.com',
      role: 'user',
      createdAt: new Date(Date.now() - 5_000),
    });

    adminAuth = makeAuthHeader(adminUser);
    userAuth = makeAuthHeader(regularUser);
  });

  it('rejects unauthenticated requests with 401 and non-admin or suspended users with 403 on all admin routes', async () => {
    const routes = [
      { method: 'get', path: '/api/v1/admin/stats' },
      { method: 'get', path: '/api/v1/admin/users' },
      { method: 'patch', path: `/api/v1/admin/users/${regularUser._id}/suspend`, body: { isSuspended: true } },
      { method: 'get', path: '/api/v1/admin/health' },
    ];

    for (const r of routes) {
      const reqUnauth = request(app)[r.method](r.path);
      if (r.body) reqUnauth.send(r.body);
      const unauth = await reqUnauth;
      expect(unauth.status, `${r.method.toUpperCase()} ${r.path} unauth`).toBe(401);

      const reqForbidden = request(app)[r.method](r.path).set('Authorization', userAuth);
      if (r.body) reqForbidden.send(r.body);
      const forbidden = await reqForbidden;
      expect(forbidden.status, `${r.method.toUpperCase()} ${r.path} non-admin`).toBe(403);
    }

    // Suspended admin must also be rejected with 403 by authenticate middleware
    adminUser.isSuspended = true;
    for (const r of routes) {
      const reqSuspended = request(app)[r.method](r.path).set('Authorization', adminAuth);
      if (r.body) reqSuspended.send(r.body);
      const suspendedRes = await reqSuspended;
      expect(suspendedRes.status, `${r.method.toUpperCase()} ${r.path} suspended admin`).toBe(403);
    }
  });

  it('returns accurate platform stats for admins', async () => {
    const suspended = seedUser({
      name: 'Bob Abuse',
      email: 'bob@example.com',
      isSuspended: true,
    });
    expect(suspended.isSuspended).toBe(true);

    stores.endpoints.set('ep1', { _id: 'ep1' });
    stores.endpoints.set('ep2', { _id: 'ep2' });

    const now = Date.now();
    const twoDaysAgo = new Date(now - 48 * 60 * 60 * 1000);
    stores.events.set('ev1', { receivedAt: new Date(now - 1_000) });
    stores.events.set('ev2', { receivedAt: twoDaysAgo });

    stores.deliveries.set('d1', { status: 'succeeded', createdAt: new Date(now - 1_000) });
    stores.deliveries.set('d2', { status: 'failed', createdAt: twoDaysAgo });

    const res = await request(app)
      .get('/api/v1/admin/stats')
      .set('Authorization', adminAuth);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      users: { total: 3, active: 2, suspended: 1 },
      endpoints: { total: 2 },
      events: { total: 2, last24h: 1 },
      deliveries: { total: 2, last24h: 1, failed: 1 },
    });
  });

  it('lists users with search, isSuspended filter, pagination, and without passwordHash', async () => {
    seedUser({ name: 'Charlie Spam', email: 'charlie@spam.io', isSuspended: true });

    const allRes = await request(app)
      .get('/api/v1/admin/users?page=1&limit=2')
      .set('Authorization', adminAuth);

    expect(allRes.status).toBe(200);
    expect(allRes.body.data.users).toHaveLength(2);
    expect(allRes.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
    expect(allRes.body.data.users[0]).not.toHaveProperty('passwordHash');

    const suspendedRes = await request(app)
      .get('/api/v1/admin/users?isSuspended=true&search=charlie')
      .set('Authorization', adminAuth);

    expect(suspendedRes.status).toBe(200);
    expect(suspendedRes.body.data.users).toHaveLength(1);
    expect(suspendedRes.body.data.users[0].email).toBe('charlie@spam.io');
  });

  it('suspends a user, revokes active refresh tokens, and allows reactivation', async () => {
    stores.refreshTokens.set('tok-active', {
      tokenHash: 'tok-active',
      userId: regularUser._id,
      revokedAt: null,
    });

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${regularUser._id}/suspend`)
      .set('Authorization', adminAuth)
      .send({ isSuspended: true, reason: 'Excessive spam' });

    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.isSuspended).toBe(true);
    expect(suspendRes.body.data.user.suspendedReason).toBe('Excessive spam');
    expect(suspendRes.body.data.user.suspendedAt).toBeTruthy();
    expect(suspendRes.body.data.user).not.toHaveProperty('passwordHash');
    expect(stores.refreshTokens.get('tok-active').revokedAt).toBeInstanceOf(Date);

    // Suspended user is immediately blocked by authenticate middleware
    const blockedRes = await request(app)
      .get('/api/v1/endpoints')
      .set('Authorization', userAuth);
    expect(blockedRes.status).toBe(403);

    const reactivateRes = await request(app)
      .patch(`/api/v1/admin/users/${regularUser._id}/suspend`)
      .set('Authorization', adminAuth)
      .send({ isSuspended: false });

    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.data.user.isSuspended).toBe(false);
    expect(reactivateRes.body.data.user.suspendedReason).toBeNull();
    expect(reactivateRes.body.data.user.suspendedAt).toBeNull();
  });

  it('rejects self-suspension, invalid userId, and unknown users', async () => {
    const selfRes = await request(app)
      .patch(`/api/v1/admin/users/${adminUser._id}/suspend`)
      .set('Authorization', adminAuth)
      .send({ isSuspended: true });
    expect(selfRes.status).toBe(400);

    const invalidRes = await request(app)
      .patch('/api/v1/admin/users/not-an-objectid/suspend')
      .set('Authorization', adminAuth)
      .send({ isSuspended: true });
    expect(invalidRes.status).toBe(422);

    const missingRes = await request(app)
      .patch(`/api/v1/admin/users/${objectId()}/suspend`)
      .set('Authorization', adminAuth)
      .send({ isSuspended: true });
    expect(missingRes.status).toBe(404);
  });

  it('returns internal health including queue depths and handles degraded state', async () => {
    const okRes = await request(app)
      .get('/api/v1/admin/health')
      .set('Authorization', adminAuth);

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.status).toBe('ready');
    expect(okRes.body.data.queues['webhook-delivery'].failed).toBe(2);

    healthState.redis = { status: 'down', error: 'ECONNREFUSED' };
    healthState.queuesError = new Error('Redis unreachable');

    const degradedRes = await request(app)
      .get('/api/v1/admin/health')
      .set('Authorization', adminAuth);

    expect(degradedRes.status).toBe(503);
    expect(degradedRes.body.data.status).toBe('degraded');
    expect(degradedRes.body.data.queues.status).toBe('unavailable');
  });
});
