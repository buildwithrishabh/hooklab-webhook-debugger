import crypto from 'node:crypto';
import net from 'node:net';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import { Queue, Worker } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const REDIS_URL = process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6379';
const parsedRedis = new URL(REDIS_URL);

function checkTcp(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
  });
}

const redisAvailable = await checkTcp(
  parsedRedis.hostname,
  Number(parsedRedis.port || 6379)
);
const requireRedis = process.env.CI === 'true' || process.env.REQUIRE_REDIS === 'true';

if (requireRedis && !redisAvailable) {
  throw new Error(
    `Redis is required when CI=true or REQUIRE_REDIS=true, but ${parsedRedis.hostname}:${parsedRedis.port || 6379} is unreachable.`
  );
}

const TEST_PREFIX = `hooklab_it_${crypto.randomBytes(4).toString('hex')}`;
const TEST_DB_NAME = `hooklab_bull_${crypto.randomBytes(4).toString('hex')}`;
const MONGO_URI = process.env.TEST_MONGO_URI || `mongodb://127.0.0.1:27017/${TEST_DB_NAME}`;
const ENC_KEY = 'a1b2c3d4e5f60718'.repeat(4);

describe('Real Redis endpointCache fail-soft behavior', () => {
  it('fails soft (returns null, does not throw) when Redis is unreachable', async () => {
    const prevRedisUrl = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://127.0.0.1:1'; // Closed port
    vi.resetModules();

    const { endpointCache } = await import('../../src/modules/endpoints/endpoint.cache.js');
    const { disconnectRedis } = await import('../../src/config/redis.js');

    try {
      const value = await endpointCache.getBySlug('ep_unreachable');
      expect(value).toBeNull();
      await expect(endpointCache.invalidateBySlug('ep_unreachable')).resolves.toBeUndefined();
    } finally {
      await disconnectRedis();
      if (prevRedisUrl === undefined) delete process.env.REDIS_URL;
      else process.env.REDIS_URL = prevRedisUrl;
    }
  });
});

describe.skipIf(!redisAvailable)(
  'Real Redis + BullMQ integration (requires running Redis on 6379)',
  () => {
    let redis;
    let bullConn;
    let queue;
    let worker;
    let Endpoint;
    let WebhookEvent;
    let EventTimeline;
    let Delivery;
    let endpointCache;
    let encryptSecret;
    let computeHmacSha256;
    let verifyWebhookSignature;
    let processDeliveryJob;
    const queueName = `${TEST_PREFIX}-delivery`;

    beforeAll(async () => {
      process.env.NODE_ENV = 'test';
      process.env.MONGO_URI = MONGO_URI;
      process.env.REDIS_URL = REDIS_URL;
      process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long';
      process.env.SECRET_ENCRYPTION_KEY = ENC_KEY;
      process.env.ALLOW_LOCAL_REPLAY_TARGETS = 'true';
      process.env.DELIVERY_TIMEOUT_MS = '5000';

      vi.resetModules();

      await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
      redis = new Redis(REDIS_URL);
      bullConn = new Redis(REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: false });

      ({ Endpoint } = await import('../../src/modules/endpoints/endpoint.model.js'));
      ({ WebhookEvent } = await import('../../src/modules/events/webhookEvent.model.js'));
      ({ EventTimeline } = await import('../../src/modules/events/eventTimeline.model.js'));
      ({ Delivery } = await import('../../src/modules/deliveries/delivery.model.js'));
      ({ endpointCache } = await import('../../src/modules/endpoints/endpoint.cache.js'));
      ({ encryptSecret } = await import('../../src/lib/crypto.js'));
      ({ computeHmacSha256, verifyWebhookSignature } = await import('../../src/lib/hmac.js'));
      ({ processDeliveryJob } = await import(
        '../../src/modules/deliveries/delivery.processor.js'
      ));

      queue = new Queue(queueName, { connection: bullConn });
    });

    beforeEach(async () => {
      await Promise.all([
        Endpoint.deleteMany({}),
        WebhookEvent.deleteMany({}),
        EventTimeline.deleteMany({}),
        Delivery.deleteMany({}),
      ]);
      vi.unstubAllGlobals();
    });

    afterAll(async () => {
      await worker?.close().catch(() => {});
      await queue?.obliterate({ force: true }).catch(() => {});
      await queue?.close().catch(() => {});
      const { disconnectRedis } = await import('../../src/config/redis.js');
      await disconnectRedis().catch(() => {});
      await bullConn?.quit().catch(() => {});
      await redis?.quit().catch(() => {});
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.connection.close();
      }
    });

    it('supports cache miss, set, hit, secretEncrypted round-trip, HMAC verification on cache hit, and invalidation', async () => {
      const slug = `ep_${crypto.randomBytes(6).toString('hex')}`;
      const rawSecret = 'whsec_cache_roundtrip_secret_999';
      const secretEncrypted = encryptSecret(rawSecret, ENC_KEY);

      const endpointDoc = {
        _id: new mongoose.Types.ObjectId(),
        ownerId: new mongoose.Types.ObjectId(),
        slug,
        isEnabled: true,
        retentionDays: 30,
        signatureConfig: {
          enabled: true,
          headerName: 'x-hook-sig',
          algorithm: 'sha256',
          secretEncrypted,
          secretHint: '…_999',
        },
        validationRules: [],
      };

      expect(await endpointCache.getBySlug(slug)).toBeNull();
      await endpointCache.setBySlug(slug, endpointDoc);

      const cached = await endpointCache.getBySlug(slug);
      expect(cached).toBeTruthy();
      expect(cached.slug).toBe(slug);
      expect(cached.signatureConfig.secretEncrypted).toBe(secretEncrypted);

      const body = '{"event":"cache.hit"}';
      const validSig = computeHmacSha256(body, rawSecret);
      const hmacResult = verifyWebhookSignature({
        rawBody: body,
        headers: { 'x-hook-sig': `sha256=${validSig}` },
        signatureConfig: cached.signatureConfig,
        encryptionKey: ENC_KEY,
      });
      expect(hmacResult.status).toBe('valid');

      await endpointCache.invalidateBySlug(slug);
      expect(await endpointCache.getBySlug(slug)).toBeNull();
    });

    it('enqueues job with deterministic jobId, processes via real BullMQ Worker, and marks Delivery succeeded', async () => {
      const ownerId = new mongoose.Types.ObjectId();
      const endpointId = new mongoose.Types.ObjectId();
      const expiresAt = new Date(Date.now() + 86400_000);

      const event = await WebhookEvent.create({
        endpointId,
        ownerId,
        method: 'POST',
        path: '/hooks/ep_test',
        headers: { 'content-type': 'application/json' },
        rawBody: '{"ok":true}',
        parsedBody: { ok: true },
        bodySizeBytes: 11,
        expiresAt,
      });

      const delivery = await Delivery.create({
        eventId: event._id,
        endpointId,
        ownerId,
        targetUrl: 'http://localhost:9999/hook',
        idempotencyKey: `idem-${Date.now()}`,
        status: 'queued',
        expiresAt,
      });

      vi.stubGlobal('fetch', async () => new Response('{"accepted":true}', { status: 200 }));

      const jobId = `delivery-${delivery._id}`;
      await queue.add(
        'deliver-event',
        {
          deliveryId: String(delivery._id),
          eventId: String(event._id),
          endpointId: String(endpointId),
          targetUrl: delivery.targetUrl,
        },
        { jobId, attempts: 2, backoff: { type: 'fixed', delay: 50 } }
      );

      // Same jobId should not create duplicate job in BullMQ
      await queue.add(
        'deliver-event',
        {
          deliveryId: String(delivery._id),
          eventId: String(event._id),
          endpointId: String(endpointId),
          targetUrl: delivery.targetUrl,
        },
        { jobId }
      );
      expect(await queue.getJobCountByTypes('waiting', 'delayed', 'active')).toBe(1);

      const completed = new Promise((resolve, reject) => {
        worker = new Worker(
          queueName,
          (job) => processDeliveryJob(job),
          { connection: bullConn, concurrency: 1 }
        );
        worker.on('completed', resolve);
        worker.on('failed', (_job, err) => reject(err));
      });

      await completed;

      const updated = await Delivery.findById(delivery._id).exec();
      expect(updated.status).toBe('succeeded');
      expect(updated.attemptCount).toBe(1);
      expect(updated.lastStatusCode).toBe(200);
    });
  }
);
