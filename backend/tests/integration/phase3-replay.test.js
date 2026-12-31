import crypto from 'node:crypto';
import request from 'supertest';
import { UnrecoverableError } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stores = {
  users: new Map(),
  refreshTokens: new Map(),
  endpoints: new Map(),
  events: new Map(),
  deliveries: new Map(),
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

function matchesFilter(doc, filter) {
  for (const [key, value] of Object.entries(filter)) {
    if (key === '_id' || key === 'endpointId' || key === 'eventId' || key === 'ownerId') {
      if (String(doc[key]) !== String(value)) return false;
    } else if (doc[key] !== value) {
      return false;
    }
  }
  return true;
}

function applyUpdate(doc, update) {
  if (update.$set) Object.assign(doc, update.$set);
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      doc[k] = (doc[k] ?? 0) + v;
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      if (!Array.isArray(doc[k])) doc[k] = [];
      doc[k].push(v);
    }
  }
  doc.updatedAt = new Date();
  return doc;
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
      const doc = { _id: objectId(), ...data, createdAt: new Date(), updatedAt: new Date() };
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
    findOne: (filter) =>
      query([...stores.endpoints.values()].find((ep) => matchesFilter(ep, filter)) ?? null),
    findByIdAndUpdate: (id, update) => {
      const ep = stores.endpoints.get(String(id));
      return query(ep ? applyUpdate(ep, update) : null);
    },
    findOneAndDelete: (filter) => {
      const ep = [...stores.endpoints.values()].find((item) => matchesFilter(item, filter));
      if (!ep) return query(null);
      stores.endpoints.delete(String(ep._id));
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
    findById: (id) => query(stores.events.get(String(id)) ?? null),
    findOne: (filter) =>
      query([...stores.events.values()].find((ev) => matchesFilter(ev, filter)) ?? null),
    deleteMany: (filter) => {
      let deletedCount = 0;
      for (const [id, ev] of stores.events.entries()) {
        if (matchesFilter(ev, filter)) {
          stores.events.delete(id);
          deletedCount += 1;
        }
      }
      return query({ deletedCount });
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
      query(stores.timelines.filter((e) => String(e.eventId) === String(eventId))),
    deleteMany: (filter) => {
      const before = stores.timelines.length;
      stores.timelines = stores.timelines.filter((e) => !matchesFilter(e, filter));
      return query({ deletedCount: before - stores.timelines.length });
    },
  },
}));

vi.mock('../../src/modules/deliveries/delivery.model.js', () => ({
  Delivery: {
    create: async (data) => {
      for (const existing of stores.deliveries.values()) {
        if (
          String(existing.endpointId) === String(data.endpointId) &&
          existing.idempotencyKey === data.idempotencyKey
        ) {
          const dupErr = new Error('E11000 duplicate key error');
          dupErr.code = 11000;
          throw dupErr;
        }
      }
      const doc = {
        _id: objectId(),
        ...data,
        attempts: [...(data.attempts ?? [])],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      doc.id = doc._id;
      stores.deliveries.set(doc._id, doc);
      return doc;
    },
    findById: (id) => query(stores.deliveries.get(String(id)) ?? null),
    findByIdAndDelete: (id) => {
      const key = String(id);
      const doc = stores.deliveries.get(key) ?? null;
      if (doc) stores.deliveries.delete(key);
      return query(doc);
    },
    findByIdAndUpdate: (id, update) => {
      const d = stores.deliveries.get(String(id));
      return query(d ? applyUpdate(d, update) : null);
    },
    findOne: (filter) =>
      query([...stores.deliveries.values()].find((d) => matchesFilter(d, filter)) ?? null),
    find: (filter) =>
      query([...stores.deliveries.values()].filter((d) => matchesFilter(d, filter))),
    countDocuments: (filter) =>
      query([...stores.deliveries.values()].filter((d) => matchesFilter(d, filter)).length),
    deleteMany: (filter) => {
      let deletedCount = 0;
      for (const [id, d] of stores.deliveries.entries()) {
        if (matchesFilter(d, filter)) {
          stores.deliveries.delete(id);
          deletedCount += 1;
        }
      }
      return query({ deletedCount });
    },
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
  ALLOW_LOCAL_REPLAY_TARGETS: false,
  DELIVERY_TIMEOUT_MS: 5000,
}));

const queueSpies = vi.hoisted(() => ({
  enqueuedDeliveries: [],
  enqueuedCleanups: [],
  enqueueError: null,
}));

const emitted = vi.hoisted(() => []);

vi.mock('../../src/config/env.js', () => ({
  getEnv: () => testEnv,
}));

vi.mock('../../src/modules/endpoints/endpoint.cache.js', () => ({
  endpointCache: {
    getBySlug: async () => null,
    setBySlug: async () => {},
    invalidateBySlug: async () => {},
  },
}));

vi.mock('../../src/queues/queues.js', () => ({
  enqueueDelivery: async (payload) => {
    if (queueSpies.enqueueError) {
      throw queueSpies.enqueueError;
    }
    queueSpies.enqueuedDeliveries.push(payload);
    return `delivery-${payload.deliveryId}`;
  },
  enqueueCleanup: async (payload) => {
    queueSpies.enqueuedCleanups.push(payload);
    return `cleanup-${payload.endpointId}`;
  },
}));

vi.mock('../../src/modules/realtime/workerEmitter.js', () => ({
  emitDeliveryUpdated: (epId, payload) => emitted.push({ epId, payload }),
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
import {
  processCleanupJob,
  processDeliveryJob,
} from '../../src/modules/deliveries/delivery.processor.js';

function createTestHarness() {
  return {
    app,
    enqueuedDeliveries: queueSpies.enqueuedDeliveries,
    enqueuedCleanups: queueSpies.enqueuedCleanups,
  };
}

async function seedOwnerEndpointAndEvent(app, email = 'owner@example.com') {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Owner',
    email,
    password: 'StrongPassword!123',
  });
  const token = reg.body.data.accessToken;

  const epRes = await request(app)
    .post('/api/v1/endpoints')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Stripe',
      destinationUrl: 'https://hooks.example.com/replay',
    });
  const endpoint = epRes.body.data.endpoint;

  const ingest = await request(app)
    .post(`/hooks/${endpoint.slug}`)
    .set('Content-Type', 'application/json')
    .send({ event: 'invoice.paid' });

  return { token, endpoint, eventId: ingest.body.eventId };
}

beforeEach(() => {
  stores.users.clear();
  stores.refreshTokens.clear();
  stores.endpoints.clear();
  stores.events.clear();
  stores.deliveries.clear();
  stores.timelines.length = 0;
  queueSpies.enqueuedDeliveries.length = 0;
  queueSpies.enqueuedCleanups.length = 0;
  queueSpies.enqueueError = null;
  emitted.length = 0;
  vi.unstubAllGlobals();
});

describe('Phase 3 — Replay enqueue, idempotency, SSRF & delivery APIs', () => {
  it('enqueues replay (202), rejects duplicate Idempotency-Key (409), blocks SSRF (400), and enforces ownership', async () => {
    const { app, enqueuedDeliveries, enqueuedCleanups } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const otherReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Other',
      email: 'other@example.com',
      password: 'StrongPassword!123',
    });
    const otherToken = otherReg.body.data.accessToken;

    // SSRF blocked
    const ssrfRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({ targetUrl: 'http://169.254.169.254/latest/meta-data/' });
    expect(ssrfRes.status).toBe(400);
    expect(ssrfRes.body.error.code).toBe('SSRF_BLOCKED');

    // Valid replay queued
    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({});
    expect(replayRes.status).toBe(202);
    expect(replayRes.body.data.status).toBe('queued');
    expect(enqueuedDeliveries).toHaveLength(1);
    const deliveryId = replayRes.body.data.deliveryId;

    // Duplicate idempotency key -> 409 with existing deliveryId
    const dupRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'idem-key-123')
      .send({});
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.details.deliveryId).toBe(deliveryId);

    // Other user cannot list or view delivery
    const crossDetail = await request(app)
      .get(`/api/v1/deliveries/${deliveryId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(crossDetail.status).toBe(404);

    // Owner can list deliveries on event and endpoint and view detail
    const evList = await request(app)
      .get(`/api/v1/events/${eventId}/deliveries`)
      .set('Authorization', `Bearer ${token}`);
    expect(evList.status).toBe(200);
    expect(evList.body.data).toHaveLength(1);

    const epList = await request(app)
      .get(`/api/v1/endpoints/${endpoint.id}/deliveries?status=queued`)
      .set('Authorization', `Bearer ${token}`);
    expect(epList.status).toBe(200);
    expect(epList.body.data).toHaveLength(1);

    // Delete endpoint enqueues event-cleanup job
    const del = await request(app)
      .delete(`/api/v1/endpoints/${endpoint.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(del.status).toBe(200);
    expect(enqueuedCleanups).toHaveLength(1);
  });

  it('rolls back delivery record when enqueueDelivery fails so Idempotency-Key can be retried', async () => {
    const { app, enqueuedDeliveries } = createTestHarness();
    const { token, eventId } = await seedOwnerEndpointAndEvent(app, 'rollback@example.com');

    queueSpies.enqueueError = new Error('Redis unavailable');
    const failedRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'retry-after-enqueue-failure')
      .send({});
    expect(failedRes.status).toBe(500);
    expect(stores.deliveries.size).toBe(0);

    queueSpies.enqueueError = null;
    const retryRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'retry-after-enqueue-failure')
      .send({});
    expect(retryRes.status).toBe(202);
    expect(stores.deliveries.size).toBe(1);
    expect(enqueuedDeliveries).toHaveLength(1);
  });
});

describe('Phase 3 — Delivery & cleanup job processors', () => {
  it('marks delivery succeeded on 2xx and emits delivery:updated', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    const fetchSpy = vi.fn(
      async () =>
        new Response('{"ok":true}', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchSpy);

    // Seed hop-by-hop headers on the stored event to verify they are stripped
    const ev = stores.events.get(eventId);
    ev.headers = {
      ...ev.headers,
      host: 'inbound.hooklab.test',
      connection: 'keep-alive',
      'content-length': '999',
      'transfer-encoding': 'chunked',
      'keep-alive': 'timeout=5',
      'x-custom-trace': 'abc-123',
    };

    const result = await processDeliveryJob({
      data: {
        deliveryId,
        eventId,
        endpointId: endpoint.id,
        targetUrl: 'https://hooks.example.com/replay',
      },
      opts: { attempts: 3 },
    });

    expect(result.succeeded).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe('https://hooks.example.com/replay');
    expect(calledInit.redirect).toBe('error');
    expect(calledInit.method).toBe('POST');
    expect(calledInit.body).toBe(ev.rawBody);
    expect(calledInit.headers['x-hooklab-replay']).toBe('true');
    expect(calledInit.headers['x-hooklab-event-id']).toBe(eventId);
    expect(calledInit.headers['x-hooklab-delivery-id']).toBe(deliveryId);
    expect(calledInit.headers['x-hooklab-attempt']).toBe('1');
    expect(calledInit.headers['x-custom-trace']).toBe('abc-123');
    for (const forbidden of ['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive']) {
      expect(calledInit.headers[forbidden]).toBeUndefined();
    }

    const stored = stores.deliveries.get(deliveryId);
    expect(stored.status).toBe('succeeded');
    expect(stored.attemptCount).toBe(1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0].payload.status).toBe('succeeded');
    expect(stores.timelines.some((t) => t.type === 'delivery_succeeded')).toBe(true);
  });

  it('truncates outbound response body snippets to 4096 bytes', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    const largeBody = 'A'.repeat(6000);
    vi.stubGlobal('fetch', async () => new Response(largeBody, { status: 200 }));

    await processDeliveryJob({
      data: {
        deliveryId,
        eventId,
        endpointId: endpoint.id,
        targetUrl: 'https://hooks.example.com/replay',
      },
      opts: { attempts: 3 },
    });

    const stored = stores.deliveries.get(deliveryId);
    expect(stored.status).toBe('succeeded');
    expect(Buffer.byteLength(stored.attempts[0].responseBodySnippet, 'utf8')).toBe(4096);
    expect(stored.attempts[0].responseBodySnippet).toBe('A'.repeat(4096));
  });

  it('fails immediately with UnrecoverableError on non-retryable 4xx', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    vi.stubGlobal('fetch', async () => new Response('bad payload', { status: 400 }));

    await expect(
      processDeliveryJob({
        data: {
          deliveryId,
          eventId,
          endpointId: endpoint.id,
          targetUrl: 'https://hooks.example.com/replay',
        },
        opts: { attempts: 3 },
      })
    ).rejects.toBeInstanceOf(UnrecoverableError);

    expect(stores.deliveries.get(deliveryId).status).toBe('failed');
    expect(stores.timelines.some((t) => t.type === 'delivery_failed')).toBe(true);
  });

  it('retries on 5xx and marks failed only on final attempt, then cleans up endpoint data', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    vi.stubGlobal('fetch', async () => new Response('server error', { status: 500 }));
    const job = {
      data: {
        deliveryId,
        eventId,
        endpointId: endpoint.id,
        targetUrl: 'https://hooks.example.com/replay',
      },
      opts: { attempts: 2 },
    };

    // Attempt 1 -> retryable Error, status returns to queued
    await expect(processDeliveryJob(job)).rejects.toThrow(/HTTP 500/);
    expect(stores.deliveries.get(deliveryId).status).toBe('queued');

    // Attempt 2 (final) -> marks failed
    await expect(processDeliveryJob(job)).rejects.toThrow(/HTTP 500/);
    expect(stores.deliveries.get(deliveryId).status).toBe('failed');
    expect(stores.deliveries.get(deliveryId).attemptCount).toBe(2);

    // Cleanup job deletes all associated records
    const counts = await processCleanupJob({ data: { endpointId: endpoint.id } });
    expect(counts.events).toBe(1);
    expect(counts.deliveries).toBe(1);
    expect(counts.timelines).toBeGreaterThanOrEqual(2);
  });

  it('blocks execution-time SSRF (DNS rebinding) with UnrecoverableError and logs reason', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    const ssrfGuard = await import('../../src/lib/ssrfGuard.js');
    const spy = vi
      .spyOn(ssrfGuard, 'validateReplayUrl')
      .mockRejectedValueOnce(new Error('Replay target resolves to a disallowed IP address'));
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(
      processDeliveryJob({
        data: {
          deliveryId,
          eventId,
          endpointId: endpoint.id,
          targetUrl: 'https://rebind.example.com/hook',
        },
        opts: { attempts: 3 },
      })
    ).rejects.toBeInstanceOf(UnrecoverableError);

    spy.mockRestore();
    expect(fetchSpy).not.toHaveBeenCalled();
    const stored = stores.deliveries.get(deliveryId);
    expect(stored.status).toBe('failed');
    expect(stored.completedAt).toBeTruthy();
    expect(stored.attempts[0].errorMessage).toMatch(/disallowed IP/i);
    expect(
      stores.timelines.some(
        (t) => t.type === 'delivery_failed' && t.metadata?.reason === 'SSRF_BLOCKED'
      )
    ).toBe(true);
  });

  it('handles request timeout (AbortError) as retryable and records timeout message', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    vi.stubGlobal('fetch', async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    });

    await expect(
      processDeliveryJob({
        data: {
          deliveryId,
          eventId,
          endpointId: endpoint.id,
          targetUrl: 'https://hooks.example.com/replay',
        },
        opts: { attempts: 3 },
      })
    ).rejects.toThrow(/timed out/i);

    const stored = stores.deliveries.get(deliveryId);
    expect(stored.status).toBe('queued');
    expect(stored.attemptCount).toBe(1);
    expect(stored.attempts[0].errorMessage).toMatch(/Request timed out after 5000ms/);
  });

  it('fails immediately with UnrecoverableError when source WebhookEvent is deleted', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    stores.events.delete(eventId);

    await expect(
      processDeliveryJob({
        data: {
          deliveryId,
          eventId,
          endpointId: endpoint.id,
          targetUrl: 'https://hooks.example.com/replay',
        },
        opts: { attempts: 3 },
      })
    ).rejects.toBeInstanceOf(UnrecoverableError);

    const stored = stores.deliveries.get(deliveryId);
    expect(stored.status).toBe('failed');
    expect(stored.completedAt).toBeTruthy();
    expect(emitted.some((e) => e.payload.status === 'failed')).toBe(true);
  });

  it('skips processing when delivery is already succeeded', async () => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;
    stores.deliveries.get(deliveryId).status = 'succeeded';

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const result = await processDeliveryJob({
      data: {
        deliveryId,
        eventId,
        endpointId: endpoint.id,
        targetUrl: 'https://hooks.example.com/replay',
      },
      opts: { attempts: 3 },
    });

    expect(result).toEqual({ skipped: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([408, 429])('treats HTTP %i as retryable rather than UnrecoverableError', async (statusCode) => {
    const { app } = createTestHarness();
    const { token, endpoint, eventId } = await seedOwnerEndpointAndEvent(app);

    const replayRes = await request(app)
      .post(`/api/v1/events/${eventId}/replays`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const deliveryId = replayRes.body.data.deliveryId;

    vi.stubGlobal('fetch', async () => new Response('retry me', { status: statusCode }));

    let caught;
    try {
      await processDeliveryJob({
        data: {
          deliveryId,
          eventId,
          endpointId: endpoint.id,
          targetUrl: 'https://hooks.example.com/replay',
        },
        opts: { attempts: 3 },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught).not.toBeInstanceOf(UnrecoverableError);
    expect(caught.message).toMatch(new RegExp(`HTTP ${statusCode}`));
    expect(stores.deliveries.get(deliveryId).status).toBe('queued');
    expect(
      stores.timelines.some((t) => t.type === 'delivery_attempted' && t.metadata?.statusCode === statusCode)
    ).toBe(true);
  });
});
