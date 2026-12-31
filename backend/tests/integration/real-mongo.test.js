import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../../src/modules/auth/user.model.js';
import { Endpoint } from '../../src/modules/endpoints/endpoint.model.js';
import { WebhookEvent } from '../../src/modules/events/webhookEvent.model.js';
import { EventTimeline } from '../../src/modules/events/eventTimeline.model.js';
import { Delivery } from '../../src/modules/deliveries/delivery.model.js';
import { encryptSecret } from '../../src/lib/crypto.js';

const TEST_DB_NAME = `hooklab_int_${crypto.randomBytes(6).toString('hex')}`;
const MONGO_URI = process.env.TEST_MONGO_URI || `mongodb://127.0.0.1:27017/${TEST_DB_NAME}`;
const ENC_KEY = 'a1b2c3d4e5f60718'.repeat(4);

describe('Real MongoDB integration — indexes & constraints', () => {
  beforeAll(async () => {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([
      User.syncIndexes(),
      Endpoint.syncIndexes(),
      WebhookEvent.syncIndexes(),
      EventTimeline.syncIndexes(),
      Delivery.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Endpoint.deleteMany({}),
      WebhookEvent.deleteMany({}),
      EventTimeline.deleteMany({}),
      Delivery.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
  });

  it('enforces unique index on User.email (E11000)', async () => {
    await User.create({
      name: 'First',
      email: 'dup@example.com',
      passwordHash: 'hash1',
    });

    await expect(
      User.create({
        name: 'Second',
        email: 'dup@example.com',
        passwordHash: 'hash2',
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('enforces unique index on Endpoint.slug (E11000)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const secretEncrypted = encryptSecret('whsec_real_secret_1234', ENC_KEY);

    await Endpoint.create({
      ownerId,
      name: 'EP 1',
      slug: 'ep_unique123456',
      signatureConfig: {
        enabled: true,
        headerName: 'x-webhook-signature',
        algorithm: 'sha256',
        secretEncrypted,
        secretHint: '…1234',
      },
    });

    await expect(
      Endpoint.create({
        ownerId,
        name: 'EP 2',
        slug: 'ep_unique123456',
        signatureConfig: {
          enabled: true,
          headerName: 'x-webhook-signature',
          algorithm: 'sha256',
          secretEncrypted,
          secretHint: '…1234',
        },
      })
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('enforces compound unique index on Delivery { endpointId, idempotencyKey } (E11000)', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const endpointId = new mongoose.Types.ObjectId();
    const eventId = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 86400_000);

    await Delivery.create({
      eventId,
      endpointId,
      ownerId,
      targetUrl: 'https://hooks.example.com/a',
      idempotencyKey: 'idem-real-1',
      status: 'queued',
      expiresAt,
    });

    await expect(
      Delivery.create({
        eventId,
        endpointId,
        ownerId,
        targetUrl: 'https://hooks.example.com/a',
        idempotencyKey: 'idem-real-1',
        status: 'queued',
        expiresAt,
      })
    ).rejects.toMatchObject({ code: 11000 });

    // Same idempotencyKey on a different endpoint MUST succeed
    const otherEndpointId = new mongoose.Types.ObjectId();
    const otherDelivery = await Delivery.create({
      eventId,
      endpointId: otherEndpointId,
      ownerId,
      targetUrl: 'https://hooks.example.com/b',
      idempotencyKey: 'idem-real-1',
      status: 'queued',
      expiresAt,
    });
    expect(otherDelivery._id).toBeTruthy();
  });

  it('configures TTL indexes (expireAfterSeconds: 0) on events, timelines, and deliveries', async () => {
    const [eventIndexes, timelineIndexes, deliveryIndexes] = await Promise.all([
      WebhookEvent.collection.indexes(),
      EventTimeline.collection.indexes(),
      Delivery.collection.indexes(),
    ]);

    const eventTtl = eventIndexes.find((idx) => idx.key?.expiresAt === 1);
    const timelineTtl = timelineIndexes.find((idx) => idx.key?.expiresAt === 1);
    const deliveryTtl = deliveryIndexes.find((idx) => idx.key?.expiresAt === 1);

    expect(eventTtl?.expireAfterSeconds).toBe(0);
    expect(timelineTtl?.expireAfterSeconds).toBe(0);
    expect(deliveryTtl?.expireAfterSeconds).toBe(0);
  });

  it('aggregates up to 25 unique failed events using ObjectId matching without starvation from 60 newer failures', async () => {
    const ownerId = new mongoose.Types.ObjectId();
    const endpointId = new mongoose.Types.ObjectId();
    const otherOwnerId = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 86400_000);
    const baseTime = Date.now();

    // Seed 25 older unique failed events
    const olderDocs = [];
    for (let i = 0; i < 25; i += 1) {
      olderDocs.push({
        eventId: new mongoose.Types.ObjectId(),
        endpointId,
        ownerId,
        targetUrl: 'https://hooks.example.com/a',
        idempotencyKey: `older-${i}`,
        status: 'failed',
        createdAt: new Date(baseTime - 10_000 + i),
        expiresAt,
      });
    }

    // Seed 1 noisy event with 60 newer failed deliveries
    const noisyEventId = new mongoose.Types.ObjectId();
    const noisyDocs = [];
    for (let i = 0; i < 60; i += 1) {
      noisyDocs.push({
        eventId: noisyEventId,
        endpointId,
        ownerId,
        targetUrl: 'https://hooks.example.com/a',
        idempotencyKey: `noisy-${i}`,
        status: 'failed',
        createdAt: new Date(baseTime + i),
        expiresAt,
      });
    }

    // Seed non-matching records (succeeded & different owner)
    const ignoredDocs = [
      {
        eventId: new mongoose.Types.ObjectId(),
        endpointId,
        ownerId,
        targetUrl: 'https://hooks.example.com/a',
        idempotencyKey: 'ignored-succeeded',
        status: 'succeeded',
        createdAt: new Date(baseTime + 500),
        expiresAt,
      },
      {
        eventId: new mongoose.Types.ObjectId(),
        endpointId,
        ownerId: otherOwnerId,
        targetUrl: 'https://hooks.example.com/a',
        idempotencyKey: 'ignored-other-owner',
        status: 'failed',
        createdAt: new Date(baseTime + 600),
        expiresAt,
      },
    ];

    await Delivery.insertMany([...olderDocs, ...noisyDocs, ...ignoredDocs]);

    // Same aggregation pipeline used in delivery.controller.js:replayFailedDeliveries
    const groups = await Delivery.aggregate([
      { $match: { endpointId, ownerId, status: 'failed' } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$eventId', latestFailedAt: { $first: '$createdAt' } } },
      { $sort: { latestFailedAt: -1 } },
      { $limit: 25 },
    ]).exec();

    expect(groups).toHaveLength(25);
    const ids = new Set(groups.map((g) => String(g._id)));
    expect(ids.size).toBe(25);
    expect(String(groups[0]._id)).toBe(String(noisyEventId));
    expect(new Date(groups[0].latestFailedAt).getTime()).toBe(baseTime + 59);

    // Passing string IDs instead of ObjectId MUST NOT match in real MongoDB
    const stringGroups = await Delivery.aggregate([
      { $match: { endpointId: String(endpointId), ownerId: String(ownerId), status: 'failed' } },
      { $limit: 25 },
    ]).exec();
    expect(stringGroups).toHaveLength(0);
  });
});
