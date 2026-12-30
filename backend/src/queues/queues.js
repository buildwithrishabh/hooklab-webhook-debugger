import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';

export const DELIVERY_QUEUE_NAME = 'webhook-delivery';
export const CLEANUP_QUEUE_NAME = 'event-cleanup';

export function createBullRedisConnection() {
  const env = getEnv();
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
  });

  client.on('error', (err) => {
    logger.error({ err }, 'BullMQ Redis connection error');
  });

  return client;
}

let queueConnection = null;
let deliveryQueue = null;
let cleanupQueue = null;

function ensureQueues() {
  if (!queueConnection) {
    queueConnection = createBullRedisConnection();
    deliveryQueue = new Queue(DELIVERY_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { age: 3600, count: 500 },
        removeOnFail: { age: 86400, count: 1000 },
      },
    });
    cleanupQueue = new Queue(CLEANUP_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { age: 3600, count: 200 },
        removeOnFail: { age: 86400, count: 500 },
      },
    });
  }
  return { deliveryQueue, cleanupQueue };
}

export async function enqueueDelivery({ deliveryId, eventId, endpointId, targetUrl }) {
  const { deliveryQueue: queue } = ensureQueues();
  const jobId = `delivery-${deliveryId}`;
  await queue.add(
    'deliver-event',
    { deliveryId, eventId, endpointId, targetUrl },
    { jobId }
  );
  return jobId;
}

export async function enqueueCleanup({ endpointId, ownerId }) {
  const { cleanupQueue: queue } = ensureQueues();
  const jobId = `cleanup-${endpointId}`;
  await queue.add(
    'cleanup-endpoint-data',
    { endpointId, ownerId },
    { jobId }
  );
  return jobId;
}

export async function getQueueStats() {
  const { deliveryQueue: dQueue, cleanupQueue: cQueue } = ensureQueues();
  const [delivery, cleanup] = await Promise.all([
    dQueue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'),
    cQueue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'),
  ]);
  return {
    [DELIVERY_QUEUE_NAME]: delivery,
    [CLEANUP_QUEUE_NAME]: cleanup,
  };
}

export async function closeQueues() {
  if (!queueConnection) {
    return;
  }
  await Promise.allSettled([deliveryQueue?.close(), cleanupQueue?.close()]);
  await queueConnection.quit().catch(() => queueConnection.disconnect());
  queueConnection = null;
  deliveryQueue = null;
  cleanupQueue = null;
}
