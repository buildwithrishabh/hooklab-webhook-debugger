import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeHmacSha256 } from '../../src/lib/hmac.js';

const stores = vi.hoisted(() => ({
  users: new Map(),
  refreshTokens: new Map(),
  endpoints: new Map(),
  events: new Map(),
  deliveries: new Map(),
  timelines: [],
}));

const queueSpies = vi.hoisted(() => ({
  enqueuedDeliveries: [],
}));

const testEnv = vi.hoisted(() => ({
  NODE_ENV: 'test',
  CORS_ORIGIN: ['http://localhost:5173'],
  STANDARD_BODY_LIMIT: '100kb',
  MAX_WEBHOOK_BODY_BYTES: 4096,
  JWT_ACCESS_SECRET: 'test-jwt-secret-that-is-at-least-32-chars-long',
  JWT_ACCESS_EXPIRES_IN: '15m',
  REFRESH_TOKEN_TTL_DAYS: 7,
  PUBLIC_BASE_URL: 'https://api.hooklab.test',
  SECRET_ENCRYPTION_KEY: 'a1b2c3d4e5f60718'.repeat(4),
  ALLOW_LOCAL_REPLAY_TARGETS: false,
  DELIVERY_TIMEOUT_MS: 5000,
}));

function objectId() {
  return crypto.randomBytes(12).toString('hex');
}

function query(value) {
  const obj = {
    select: () => obj,
    sort: (spec) => {
      if (Array.isArray(value) && spec) {
        const [[field, dir]] = Object.entries(spec);
        value.sort((a, b) => {
          const av = a[field] instanceof Date ? a[field].getTime() : a[field];
          const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
          return dir < 0 ? bv - av : av - bv;
        });
      }
      return obj;
    },
    skip: (n) => {
      if (Array.isArray(value)) return query(value.slice(n));
      return obj;
    },
    limit: (n) => {
      if (Array.isArray(value)) return query(value.slice(0, n));
      return obj;
    },
    exec: async () => value,
  };
  return obj;
}

function matchesFilter(doc, filter = {}) {
  for (const [key, expected] of Object.entries(filter)) {
    if (String(doc[key]) !== String(expected)) return false;
  }
  return true;
}

vi.mock('../../src/config/env.js', () => ({ getEnv: () => testEnv }));

vi.mock('../../src/modules/endpoints/endpoint.cache.js', () => ({
  endpointCache: {
    getBySlug: async () => null,
    setBySlug: async () => {},
    invalidateBySlug: async () => {},
  },
}));

vi.mock('../../src/queues/queues.js', () => ({
  enqueueDelivery: async (payload) => {
    queueSpies.enqueuedDeliveries.push(payload);
    return `delivery-${payload.deliveryId}`;
  },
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

vi.mock('../../src/modules/auth/user.model.js', () => ({
  User: {
    findOne: ({ email }) =>
      query([...stores.users.values()].find((u) => u.email === email) ?? null),
    findById: (id) => query(stores.users.get(String(id)) ?? null),
    create: async (data) => {
      const id = objectId();
      const doc = { _id: id, id, ...data, createdAt: new Date(), updatedAt: new Date() };
      stores.users.set(id, doc);
      return doc;
    },
  },
}));

vi.mock('../../src/modules/auth/refreshToken.model.js', () => ({
  RefreshToken: {
    create: async (data) => {
      const id = objectId();
      const doc = { _id: id, id, ...data };
      stores.refreshTokens.set(id, doc);
      return doc;
    },
  },
}));

vi.mock('../../src/modules/endpoints/endpoint.model.js', () => ({
  Endpoint: {
    create: async (data) => {
      const id = objectId();
      const doc = { _id: id, id, ...data, createdAt: new Date(), updatedAt: new Date() };
      stores.endpoints.set(id, doc);
      return doc;
    },
    findOne: (filter) =>
      query([...stores.endpoints.values()].find((e) => matchesFilter(e, filter)) ?? null),
    findByIdAndUpdate: (id, update) => {
      const ep = stores.endpoints.get(String(id));
      if (!ep) return query(null);
      if (update.$inc?.eventCount) ep.eventCount += update.$inc.eventCount;
      if (update.$set) Object.assign(ep, update.$set);
      return query(ep);
    },
  },
}));

vi.mock('../../src/modules/events/webhookEvent.model.js', () => ({
  WebhookEvent: {
    create: async (data) => {
      const id = objectId();
      const doc = { _id: id, id, ...data };
      stores.events.set(id, doc);
      return doc;
    },
    findOne: (filter) =>
      query([...stores.events.values()].find((e) => matchesFilter(e, filter)) ?? null),
  },
}));

vi.mock('../../src/modules/events/eventTimeline.model.js', () => ({
  EventTimeline: {
    create: async (data) => {
      const id = objectId();
      const doc = { _id: id, id, ...data };
      stores.timelines.push(doc);
      return doc;
    },
    find: (filter) =>
      query(stores.timelines.filter((t) => matchesFilter(t, filter))),
  },
}));

vi.mock('../../src/modules/deliveries/delivery.model.js', () => ({
  Delivery: {
    create: async (data) => {
      const id = objectId();
      const doc = {
        _id: id,
        id,
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      stores.deliveries.set(id, doc);
      return doc;
    },
    find: (filter) =>
      query([...stores.deliveries.values()].filter((d) => matchesFilter(d, filter))),
    findByIdAndDelete: (id) => {
      const key = String(id);
      const doc = stores.deliveries.get(key) ?? null;
      if (doc) stores.deliveries.delete(key);
      return query(doc);
    },
    aggregate: (pipeline) => {
      const match = pipeline.find((s) => s.$match)?.$match || {};
      const limitStage = pipeline.find((s) => s.$limit)?.$limit ?? 25;
      const matched = [...stores.deliveries.values()]
        .filter((d) => matchesFilter(d, match))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const groups = new Map();
      for (const item of matched) {
        const key = String(item.eventId);
        if (!groups.has(key)) {
          groups.set(key, { _id: item.eventId, latestFailedAt: item.createdAt });
        }
      }
      return query([...groups.values()].slice(0, limitStage));
    },
    findByIdAndUpdate: (id, update) => {
      const doc = stores.deliveries.get(String(id));
      if (!doc) return query(null);
      if (update.$set) Object.assign(doc, update.$set);
      return query(doc);
    },
  },
}));

import { app } from '../../src/app.js';

beforeEach(() => {
  stores.users.clear();
  stores.refreshTokens.clear();
  stores.endpoints.clear();
  stores.events.clear();
  stores.deliveries.clear();
  stores.timelines.length = 0;
  queueSpies.enqueuedDeliveries.length = 0;
});

async function setupUserAndEndpoint() {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Owner',
    email: 'phase4@example.com',
    password: 'StrongPassword!123',
  });
  const token = reg.body.data.accessToken;

  const epRes = await request(app)
    .post('/api/v1/endpoints')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Verified Stripe',
      destinationUrl: 'https://hooks.example.com/replay',
      signatureConfig: {
        enabled: true,
        headerName: 'X-Stripe-Sig',
      },
      validationRules: [
        { field: 'event', type: 'string', required: true, enum: ['invoice.paid', 'invoice.failed'] },
        { field: 'data.amount', type: 'number', required: true },
      ],
    });

  return {
    token,
    endpoint: epRes.body.data.endpoint,
    secret: epRes.body.data.secretOnce,
  };
}

describe('Phase 4 — HMAC verification, payload validation, compare & batch replay', () => {
  it('verifies HMAC signatures, validates JSON rules, skips non-JSON, and logs timeline entries', async () => {
    const { token, endpoint, secret } = await setupUserAndEndpoint();

    // 1. Valid signature + valid JSON payload
    const validBody = JSON.stringify({ event: 'invoice.paid', data: { amount: 2500 } });
    const validSig = computeHmacSha256(validBody, secret);
    const r1 = await request(app)
      .post(`/hooks/${endpoint.slug}`)
      .set('Content-Type', 'application/json')
      .set('X-Stripe-Sig', `sha256=${validSig}`)
      .send(validBody);
    expect(r1.status).toBe(200);

    const ev1 = stores.events.get(r1.body.eventId);
    expect(ev1.signatureStatus).toBe('valid');
    expect(ev1.validationStatus).toBe('valid');
    expect(ev1.validationErrors).toEqual([]);

    const tl1 = stores.timelines.filter((t) => t.eventId === r1.body.eventId).map((t) => t.type);
    expect(tl1).toContain('signature_verified');
    expect(tl1).toContain('validated');

    // 2. Invalid signature + invalid JSON payload (event still captured!)
    const badBody = JSON.stringify({ event: 'unknown', data: { amount: 'wrong' } });
    const r2 = await request(app)
      .post(`/hooks/${endpoint.slug}`)
      .set('Content-Type', 'application/json')
      .set('X-Stripe-Sig', '0'.repeat(64))
      .send(badBody);
    expect(r2.status).toBe(200);

    const ev2 = stores.events.get(r2.body.eventId);
    expect(ev2.signatureStatus).toBe('invalid');
    expect(ev2.validationStatus).toBe('invalid');
    expect(ev2.validationErrors).toHaveLength(2);

    const tl2 = stores.timelines.filter((t) => t.eventId === r2.body.eventId).map((t) => t.type);
    expect(tl2).toContain('signature_failed');
    expect(tl2).toContain('validation_failed');

    // 3. Missing signature + non-JSON payload
    const r3 = await request(app)
      .post(`/hooks/${endpoint.slug}`)
      .set('Content-Type', 'text/plain')
      .send('plain webhook text');
    expect(r3.status).toBe(200);

    const ev3 = stores.events.get(r3.body.eventId);
    expect(ev3.signatureStatus).toBe('missing');
    expect(ev3.validationStatus).toBe('skipped_non_json');

    // 4. Compare event 1 vs event 2
    const cmp = await request(app)
      .get(`/api/v1/endpoints/${endpoint.id}/events/compare?leftId=${ev1.id}&rightId=${ev2.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(cmp.status).toBe(200);
    expect(cmp.body.data.body.isJsonCompared).toBe(true);
    expect(cmp.body.data.body.changed).toEqual({
      'data.amount': { left: 2500, right: 'wrong' },
      event: { left: 'invoice.paid', right: 'unknown' },
    });
  });

  it('batch-replays unique failed deliveries capped at 25 and enforces SSRF', async () => {
    const { token, endpoint } = await setupUserAndEndpoint();

    // Seed 2 events, with 3 failed deliveries (one event failed twice)
    const evA = objectId();
    const evB = objectId();
    stores.events.set(evA, { _id: evA, id: evA, endpointId: endpoint.id, ownerId: stores.users.keys().next().value });
    stores.events.set(evB, { _id: evB, id: evB, endpointId: endpoint.id, ownerId: stores.users.keys().next().value });

    const ownerId = stores.users.keys().next().value;
    for (const evId of [evA, evA, evB]) {
      const id = objectId();
      stores.deliveries.set(id, {
        _id: id,
        id,
        eventId: evId,
        endpointId: endpoint.id,
        ownerId,
        status: 'failed',
        createdAt: new Date(),
      });
    }

    // SSRF blocked
    const ssrfRes = await request(app)
      .post(`/api/v1/endpoints/${endpoint.id}/replays/failed`)
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUrl: 'http://127.0.0.1:8080/internal' });
    expect(ssrfRes.status).toBe(400);
    expect(ssrfRes.body.error.code).toBe('SSRF_BLOCKED');

    // Valid batch replay deduplicates evA -> queues 2 unique events
    const res = await request(app)
      .post(`/api/v1/endpoints/${endpoint.id}/replays/failed`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(202);
    expect(res.body.data.queuedCount).toBe(2);
    expect(queueSpies.enqueuedDeliveries).toHaveLength(2);
  });

  it('caps batch replay at 25 unique events even when more than 25 failed deliveries exist', async () => {
    const { token, endpoint } = await setupUserAndEndpoint();
    const ownerId = stores.users.keys().next().value;

    for (let i = 0; i < 30; i += 1) {
      const evId = objectId();
      stores.events.set(evId, {
        _id: evId,
        id: evId,
        endpointId: endpoint.id,
        ownerId,
      });
      const delId = objectId();
      stores.deliveries.set(delId, {
        _id: delId,
        id: delId,
        eventId: evId,
        endpointId: endpoint.id,
        ownerId,
        status: 'failed',
        createdAt: new Date(Date.now() + i),
      });
    }

    const res = await request(app)
      .post(`/api/v1/endpoints/${endpoint.id}/replays/failed`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(202);
    expect(res.body.data.queuedCount).toBe(25);
    expect(res.body.data.deliveries).toHaveLength(25);
    expect(queueSpies.enqueuedDeliveries).toHaveLength(25);

    const uniqueIds = new Set(res.body.data.deliveries.map((d) => d.eventId));
    expect(uniqueIds.size).toBe(25);
  });

  it('finds 25 unique failed events even when one event has 60 newer failed deliveries', async () => {
    const { token, endpoint } = await setupUserAndEndpoint();
    const ownerId = stores.users.keys().next().value;
    const baseTime = Date.now();

    // Seed 25 older unique failed events
    for (let i = 0; i < 25; i += 1) {
      const evId = objectId();
      stores.events.set(evId, {
        _id: evId,
        id: evId,
        endpointId: endpoint.id,
        ownerId,
      });
      const delId = objectId();
      stores.deliveries.set(delId, {
        _id: delId,
        id: delId,
        eventId: evId,
        endpointId: endpoint.id,
        ownerId,
        status: 'failed',
        createdAt: new Date(baseTime - 10_000 + i),
      });
    }

    // Seed 1 noisy event with 60 newer failed deliveries
    const noisyEventId = objectId();
    stores.events.set(noisyEventId, {
      _id: noisyEventId,
      id: noisyEventId,
      endpointId: endpoint.id,
      ownerId,
    });
    for (let i = 0; i < 60; i += 1) {
      const delId = objectId();
      stores.deliveries.set(delId, {
        _id: delId,
        id: delId,
        eventId: noisyEventId,
        endpointId: endpoint.id,
        ownerId,
        status: 'failed',
        createdAt: new Date(baseTime + i),
      });
    }

    const res = await request(app)
      .post(`/api/v1/endpoints/${endpoint.id}/replays/failed`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(202);
    expect(res.body.data.queuedCount).toBe(25);
    const uniqueIds = new Set(res.body.data.deliveries.map((d) => d.eventId));
    expect(uniqueIds.size).toBe(25);
    expect(uniqueIds.has(noisyEventId)).toBe(true);
  });

  it('rejects cross-user access with 404 on /events/compare and /replays/failed', async () => {
    const { endpoint } = await setupUserAndEndpoint();
    const ownerId = stores.users.keys().next().value;

    const ev1 = objectId();
    const ev2 = objectId();
    stores.events.set(ev1, { _id: ev1, id: ev1, endpointId: endpoint.id, ownerId, parsedBody: { a: 1 }, headers: {} });
    stores.events.set(ev2, { _id: ev2, id: ev2, endpointId: endpoint.id, ownerId, parsedBody: { a: 2 }, headers: {} });

    const otherReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Intruder',
      email: 'intruder@example.com',
      password: 'StrongPassword!123',
    });
    const otherToken = otherReg.body.data.accessToken;

    const compareRes = await request(app)
      .get(`/api/v1/endpoints/${endpoint.id}/events/compare?leftId=${ev1}&rightId=${ev2}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(compareRes.status).toBe(404);

    const replayFailedRes = await request(app)
      .post(`/api/v1/endpoints/${endpoint.id}/replays/failed`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({});
    expect(replayFailedRes.status).toBe(404);
    expect(queueSpies.enqueuedDeliveries).toHaveLength(0);
  });
});
