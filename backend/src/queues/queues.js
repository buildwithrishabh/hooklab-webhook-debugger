import { Queue } from 'bullmq';
import Redis from 'ioredis';

export const DELIVERY_QUEUE_NAME = 'webhook-delivery';
export const CLEANUP_QUEUE_NAME = 'event-cleanup';

export function createBullRedisConnection(redisUrl, logger) {
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
  });

  client.on('error', (err) => {
    logger?.error({ err }, 'BullMQ Redis connection error');
  });

  return client;
}

export function createQueues({ redisUrl, logger }) {
  const connection = createBullRedisConnection(redisUrl, logger);

  const deliveryQueue = new Queue(DELIVERY_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { age: 3600, count: 500 },
      removeOnFail: { age: 86400, count: 1000 },
    },
  });

  const cleanupQueue = new Queue(CLEANUP_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { age: 3600, count: 200 },
      removeOnFail: { age: 86400, count: 500 },
    },
  });

  const enqueueDelivery = async ({ deliveryId, eventId, endpointId, targetUrl }) => {
    const jobId = `delivery-${deliveryId}`;
    await deliveryQueue.add(
      'deliver-event',
      { deliveryId, eventId, endpointId, targetUrl },
      { jobId }
    );
    return jobId;
  };

  const enqueueCleanup = async ({ endpointId, ownerId }) => {
    const jobId = `cleanup-${endpointId}`;
    await cleanupQueue.add(
      'cleanup-endpoint-data',
      { endpointId, ownerId },
      { jobId }
    );
    return jobId;
  };

  const close = async () => {
    await Promise.allSettled([deliveryQueue.close(), cleanupQueue.close()]);
    await connection.quit().catch(() => connection.disconnect());
  };

  return {
    deliveryQueue,
    cleanupQueue,
    enqueueDelivery,
    enqueueCleanup,
    close,
  };
}
