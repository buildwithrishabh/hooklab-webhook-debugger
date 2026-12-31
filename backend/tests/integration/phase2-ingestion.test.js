import crypto from 'node:crypto';
import http from 'node:http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stores = {
  users: new Map(),
  refreshTokens: new Map(),
  endpoints: new Map(),
  events: new Map(),
  timelines: [],
};

function objectId() {
  return crypto.randomBytes(12).toString('hex');
}

function query(result) {
  let data = result;
  const q = {
    select: () => q,
    sort: (spec) => {
      if (Array.isArray(data) && spec) {
        const [[field, dir]] = Object.entries(spec);
        data = [...data].sort((a, b) => {
          const av = new Date(a[field]).getTime();
          const bv = new Date(b[field]).getTime();
          return dir === -1 ? bv - av : av - bv;
        });
      }
      return q;
    },
    skip: (n) => {
      if (Array.isArray(data)) data = data.slice(n);
      return q;
    },
    limit: (n) => {
      if (Array.isArray(data)) data = data.slice(0, n);
      return q;
    },
    exec: async () => data,
  };
  return q;
}

function matchesEventFilter(ev, filter) {
  if (filter._id && String(ev._id) !== String(filter._id)) return false;
  if (filter.endpointId && String(ev.endpointId) !== String(filter.endpointId)) return false;
  if (filter.ownerId && String(ev.ownerId) !== String(filter.ownerId)) return false;
  if (filter.method && ev.method !== filter.method) return false;
  if (filter.validationStatus && ev.validationStatus !== filter.validationStatus) return false;
  if (filter.signatureStatus && ev.signatureStatus !== filter.signatureStatus) return false;
  if (filter.firstInspectedAt === null && ev.firstInspectedAt !== null) return false;
  if (filter.receivedAt) {
    const t = new Date(ev.receivedAt).getTime();
    if (filter.receivedAt.$gte && t < filter.receivedAt.$gte.getTime()) return false;
    if (filter.receivedAt.$lte && t > filter.receivedAt.$lte.getTime()) return false;
  }
  if (filter.$or) {
    const hit = filter.$or.some((cond) => {
      if (cond.rawBody) return cond.rawBody.test(ev.rawBody || '');
      if (cond.path) return cond.path.test(ev.path || '');
      return false;
    });
    if (!hit) return false;
  }
  return true;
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
    findOneAndUpdate: ({ tokenHash }, update) => {
      const doc = stores.refreshTokens.get(tokenHash);
      if (!doc || doc.revokedAt) return query(null);
      Object.assign(doc, update);
      return query(doc);
    },
    updateMany: ({ userId }, update) => {
      for (const doc of stores.refreshTokens.values()) {
        if (String(doc.userId) === String(userId) && !doc.revokedAt) {
          Object.assign(doc, update);
        }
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
      doc.id = doc._id;
      stores.endpoints.set(doc._id, doc);
      return doc;
    },
    findOne: (filter) => {
      const ep = [...stores.endpoints.values()].find((item) => {
        if (filter._id && String(item._id) !== String(filter._id)) return false;
        if (filter.ownerId && String(item.ownerId) !== String(filter.ownerId)) return false;
        if (filter.slug && item.slug !== filter.slug) return false;
        return true;
      });
      return query(ep ?? null);
    },
    findByIdAndUpdate: (id, update) => {
      const ep = stores.endpoints.get(String(id));
      if (!ep) return query(null);
      if (update.$inc) {
        for (const [key, val] of Object.entries(update.$inc)) {
          ep[key] = (ep[key] ?? 0) + val;
        }
      }
      if (update.$set) {
        Object.assign(ep, update.$set);
      }
      return query(ep);
    },
    findOneAndUpdate: ({ _id, ownerId }, update) => {
      const ep = stores.endpoints.get(String(_id));
      if (!ep || String(ep.ownerId) !== String(ownerId)) return query(null);
      Object.assign(ep, update.$set ?? update);
      return query(ep);
    },
  },
}));

vi.mock('../../src/modules/events/webhookEvent.model.js', () => ({
  WebhookEvent: {
    create: async (data) => {
      const doc = { _id: objectId(), ...data };
      doc.id = doc._id;
      stores.events.set(doc._id, doc);
      return doc;
    },
    find: (filter) =>
      query([...stores.events.values()].filter((ev) => matchesEventFilter(ev, filter))),
    countDocuments: (filter) =>
      query(
        [...stores.events.values()].filter((ev) => matchesEventFilter(ev, filter)).length
      ),
    findOne: (filter) =>
      query(
        [...stores.events.values()].find((ev) => matchesEventFilter(ev, filter)) ?? null
      ),
    findOneAndUpdate: (filter, update) => {
      const ev = [...stores.events.values()].find((item) =>
        matchesEventFilter(item, filter)
      );
      if (!ev) return query(null);
      Object.assign(ev, update.$set ?? update);
      return query(ev);
    },
  },
}));

vi.mock('../../src/modules/events/eventTimeline.model.js', () => ({
  EventTimeline: {
    create: async (data) => {
      const doc = { _id: objectId(), ...data };
      doc.id = doc._id;
      stores.timelines.push(doc);
      return doc;
    },
    find: ({ eventId }) =>
      query(stores.timelines.filter((entry) => String(entry.eventId) === String(eventId))),
  },
}));

const testEnv = vi.hoisted(() => ({
  NODE_ENV: 'test',
  CORS_ORIGIN: ['http://localhost:5173'],
  STANDARD_BODY_LIMIT: '100kb',
  MAX_WEBHOOK_BODY_BYTES: 1024,
  JWT_ACCESS_SECRET: 'test-jwt-secret-that-is-at-least-32-chars-long',
  JWT_ACCESS_EXPIRES_IN: '15m',
  REFRESH_TOKEN_TTL_DAYS: 7,
  PUBLIC_BASE_URL: 'https://api.hooklab.test',
  SECRET_ENCRYPTION_KEY: 'a1b2c3d4e5f60718'.repeat(4),
}));

const slugCache = vi.hoisted(() => new Map());

vi.mock('../../src/config/env.js', () => ({
  getEnv: () => testEnv,
}));

vi.mock('../../src/modules/endpoints/endpoint.cache.js', () => ({
  endpointCache: {
    getBySlug: async (slug) => slugCache.get(slug) ?? null,
    setBySlug: async (slug, doc) => {
      slugCache.set(slug, { ...doc });
    },
    invalidateBySlug: async (slug) => {
      slugCache.delete(slug);
    },
  },
}));

vi.mock('../../src/queues/queues.js', () => ({
  enqueueDelivery: async () => 'delivery-noop',
  enqueueCleanup: async () => 'cleanup-noop',
}));

import { app } from '../../src/app.js';
import {
  closeRealtimeServer,
  initRealtimeServer,
} from '../../src/modules/realtime/socket.js';

function createTestHarness() {
  const server = http.createServer(app);
  initRealtimeServer(server);
  const realtime = { close: () => closeRealtimeServer() };

  return { app, server, realtime, slugCache };
}

async function registerUser(app, email, name = 'Test User') {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'StrongPassword!123',
  });
  return {
    token: res.body.data.accessToken,
    userId: res.body.data.user.id,
  };
}

async function createEndpoint(app, token, name = 'Test Endpoint') {
  const res = await request(app)
    .post('/api/v1/endpoints')
    .set('Authorization', `Bearer ${token}`)
    .send({ name });
  return res.body.data.endpoint;
}

beforeEach(() => {
  stores.users.clear();
  stores.refreshTokens.clear();
  stores.endpoints.clear();
  stores.events.clear();
  stores.timelines.length = 0;
  slugCache.clear();
});

describe('Phase 2 — Webhook ingestion, history & timeline', () => {
  it('captures JSON and plain-text payloads, updates endpoint counters, and logs received timeline', async () => {
    const { app, slugCache } = createTestHarness();
    const { token } = await registerUser(app, 'owner@example.com');
    const ep = await createEndpoint(app, token, 'Payments');

    const jsonRes = await request(app)
      .post(`/hooks/${ep.slug}?source=stripe`)
      .set('Content-Type', 'application/json')
      .send({ event: 'payment.succeeded', amount: 1500 });

    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.received).toBe(true);
    expect(jsonRes.body.eventId).toBeTruthy();
    expect(slugCache.has(ep.slug)).toBe(true);

    const textRes = await request(app)
      .put(`/hooks/${ep.slug}`)
      .set('Content-Type', 'text/plain')
      .send('hello raw webhook');

    expect(textRes.status).toBe(200);

    const storedEp = stores.endpoints.get(ep.id);
    expect(storedEp.eventCount).toBe(2);
    expect(storedEp.lastEventAt).toBeTruthy();

    const jsonEvent = stores.events.get(jsonRes.body.eventId);
    expect(jsonEvent.parsedBody).toEqual({ event: 'payment.succeeded', amount: 1500 });
    expect(jsonEvent.query).toEqual({ source: 'stripe' });

    const textEvent = stores.events.get(textRes.body.eventId);
    expect(textEvent.parsedBody).toBeNull();
    expect(textEvent.rawBody).toBe('hello raw webhook');
    expect(stores.timelines).toHaveLength(2);
    expect(stores.timelines[0].type).toBe('received');
  });

  it('returns 404 for unknown slug, 410 for disabled endpoint, and 413 for oversized body', async () => {
    const { app } = createTestHarness();
    const { token } = await registerUser(app, 'owner@example.com');
    const ep = await createEndpoint(app, token);

    const unknown = await request(app)
      .post('/hooks/ep_doesnotexist')
      .send({ ok: true });
    expect(unknown.status).toBe(404);

    const oversized = await request(app)
      .post(`/hooks/${ep.slug}`)
      .set('Content-Type', 'text/plain')
      .send('x'.repeat(testEnv.MAX_WEBHOOK_BODY_BYTES + 10));
    expect(oversized.status).toBe(413);

    await request(app)
      .post(`/api/v1/endpoints/${ep.id}/toggle`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isEnabled: false });

    const disabled = await request(app)
      .post(`/hooks/${ep.slug}`)
      .send({ ok: true });
    expect(disabled.status).toBe(410);
  });

  it('uses Redis cache on hit without querying MongoDB, handles malformed JSON and +json, and enforces raw-body limit without Content-Length', async () => {
    const { app, slugCache } = createTestHarness();
    const { Endpoint } = await import('../../src/modules/endpoints/endpoint.model.js');
    const { token } = await registerUser(app, 'cache@example.com');
    const ep = await createEndpoint(app, token, 'Cache Test');

    // First request populates cache
    const first = await request(app)
      .post(`/hooks/${ep.slug}`)
      .set('Content-Type', 'application/vnd.api+json')
      .send('{"data":{"id":"1"}}');
    expect(first.status).toBe(200);
    expect(slugCache.has(ep.slug)).toBe(true);
    expect(stores.events.get(first.body.eventId).parsedBody).toEqual({
      data: { id: '1' },
    });

    // Second request MUST hit cache and skip Endpoint.findOne
    const findSpy = vi.spyOn(Endpoint, 'findOne');
    const malformed = await request(app)
      .post(`/hooks/${ep.slug}`)
      .set('Content-Type', 'application/json')
      .send('{not valid json');
    expect(malformed.status).toBe(200);
    expect(findSpy).not.toHaveBeenCalled();
    findSpy.mockRestore();

    const malformedEvent = stores.events.get(malformed.body.eventId);
    expect(malformedEvent.rawBody).toBe('{not valid json');
    expect(malformedEvent.parsedBody).toBeNull();

    // Chunked transfer encoding (no Content-Length) exceeding MAX_WEBHOOK_BODY_BYTES -> 413
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
      const status = await new Promise((resolve, reject) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path: `/hooks/${ep.slug}`,
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain',
              'Transfer-Encoding': 'chunked',
            },
          },
          (res) => {
            res.resume();
            res.on('end', () => resolve(res.statusCode));
          }
        );
        req.on('error', reject);
        req.write('a'.repeat(testEnv.MAX_WEBHOOK_BODY_BYTES - 10));
        req.write('b'.repeat(50));
        req.end();
      });
      expect(status).toBe(413);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('supports pagination, method filter, search, owner isolation, first-view inspection, and timeline', async () => {
    const { app } = createTestHarness();
    const owner = await registerUser(app, 'owner@example.com', 'Owner');
    const other = await registerUser(app, 'other@example.com', 'Other');
    const ep = await createEndpoint(app, owner.token);

    const e1 = await request(app)
      .post(`/hooks/${ep.slug}`)
      .set('Content-Type', 'application/json')
      .send({ type: 'invoice.paid' });
    await request(app)
      .get(`/hooks/${ep.slug}`);
    await request(app)
      .post(`/hooks/${ep.slug}`)
      .set('Content-Type', 'application/json')
      .send({ type: 'invoice.failed' });

    const page1 = await request(app)
      .get(`/api/v1/endpoints/${ep.id}/events?page=1&limit=2`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const filtered = await request(app)
      .get(`/api/v1/endpoints/${ep.id}/events?method=POST&search=paid`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].id).toBe(e1.body.eventId);

    const crossList = await request(app)
      .get(`/api/v1/endpoints/${ep.id}/events`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(crossList.status).toBe(404);

    // First detail view sets firstInspectedAt and appends 'inspected' timeline entry
    const detail1 = await request(app)
      .get(`/api/v1/events/${e1.body.eventId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(detail1.status).toBe(200);
    expect(detail1.body.data.event.firstInspectedAt).toBeTruthy();

    // Second detail view does NOT append a duplicate 'inspected' timeline entry
    await request(app)
      .get(`/api/v1/events/${e1.body.eventId}`)
      .set('Authorization', `Bearer ${owner.token}`);

    const timeline = await request(app)
      .get(`/api/v1/events/${e1.body.eventId}/timeline`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(timeline.status).toBe(200);
    expect(timeline.body.data.map((item) => item.type)).toEqual([
      'received',
      'inspected',
    ]);
  });
});

describe('Phase 2 — Socket.IO /ws live inspector', () => {
  it('enforces JWT auth, owner-checked room join, and emits webhook:received live', async () => {
    const { app, server, realtime } = createTestHarness();
    const owner = await registerUser(app, 'owner@example.com', 'Owner');
    const other = await registerUser(app, 'other@example.com', 'Other');
    const ep = await createEndpoint(app, owner.token);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const wsUrl = `http://127.0.0.1:${port}/ws`;

    // Unauthenticated connection rejected
    const unauthError = await new Promise((resolve) => {
      const client = ioClient(wsUrl, { reconnection: false });
      client.on('connect_error', (err) => {
        client.close();
        resolve(err);
      });
    });
    expect(unauthError.message).toMatch(/authentication required/i);

    const ownerSocket = ioClient(wsUrl, {
      auth: { token: owner.token },
      reconnection: false,
    });
    const otherSocket = ioClient(wsUrl, {
      auth: { token: other.token },
      reconnection: false,
    });

    await Promise.all([
      new Promise((resolve) => ownerSocket.on('connect', resolve)),
      new Promise((resolve) => otherSocket.on('connect', resolve)),
    ]);

    try {
      const otherJoin = await new Promise((resolve) =>
        otherSocket.emit('endpoint:join', { endpointId: ep.id }, resolve)
      );
      expect(otherJoin.ok).toBe(false);

      const ownerJoin = await new Promise((resolve) =>
        ownerSocket.emit('endpoint:join', { endpointId: ep.id }, resolve)
      );
      expect(ownerJoin.ok).toBe(true);

      const receivedPromise = new Promise((resolve) =>
        ownerSocket.once('webhook:received', resolve)
      );

      const ingestRes = await request(app)
        .post(`/hooks/${ep.slug}`)
        .set('Content-Type', 'application/json')
        .send({ live: true });
      expect(ingestRes.status).toBe(200);

      const livePayload = await receivedPromise;
      expect(livePayload.id).toBe(ingestRes.body.eventId);
      expect(livePayload.endpointId).toBe(ep.id);
      expect(livePayload.method).toBe('POST');
    } finally {
      ownerSocket.close();
      otherSocket.close();
      await realtime.close();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
