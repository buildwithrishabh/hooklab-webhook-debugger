import { Worker } from 'bullmq';
import { Emitter } from '@socket.io/redis-emitter';
import { getEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { connectMongo, disconnectMongo } from './config/mongo.js';
import { createRedisClient, connectRedis, disconnectRedis } from './config/redis.js';
import {
  CLEANUP_QUEUE_NAME,
  DELIVERY_QUEUE_NAME,
  createBullRedisConnection,
} from './queues/queues.js';
import {
  processCleanupJob,
  processDeliveryJob,
} from './modules/deliveries/delivery.processor.js';

async function startWorker() {
  const env = getEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, nodeEnv: env.NODE_ENV });

  await connectMongo(env.MONGO_URI, logger);

  // Separate Redis client for Socket.IO cross-process event emitter
  const emitterRedis = createRedisClient(env.REDIS_URL, logger);
  await connectRedis(emitterRedis);
  const ioEmitter = new Emitter(emitterRedis);

  const emitDeliveryUpdated = (endpointId, deliverySummary) => {
    ioEmitter.of('/ws').to(`endpoint:${endpointId}`).emit('delivery:updated', deliverySummary);
  };

  const deliveryConnection = createBullRedisConnection(env.REDIS_URL, logger);
  const cleanupConnection = createBullRedisConnection(env.REDIS_URL, logger);

  const deliveryWorker = new Worker(
    DELIVERY_QUEUE_NAME,
    (job) => processDeliveryJob(job, { env, logger, emitDeliveryUpdated }),
    {
      connection: deliveryConnection,
      concurrency: env.WORKER_CONCURRENCY,
    }
  );

  const cleanupWorker = new Worker(
    CLEANUP_QUEUE_NAME,
    (job) => processCleanupJob(job, { logger }),
    {
      connection: cleanupConnection,
      concurrency: 2,
    }
  );

  deliveryWorker.on('failed', (job, err) => {
    logger.warn({ jobId: job?.id, err: err?.message }, 'Delivery job failed');
  });

  cleanupWorker.on('failed', (job, err) => {
    logger.warn({ jobId: job?.id, err: err?.message }, 'Cleanup job failed');
  });

  logger.info(
    { concurrency: env.WORKER_CONCURRENCY },
    'HookLab BullMQ workers started'
  );

  let isShuttingDown = false;

  async function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info(`${signal} received. Shutting down workers...`);

    const timer = setTimeout(() => {
      logger.error('Worker shutdown timed out. Exiting forcefully.');
      process.exit(1);
    }, env.SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    try {
      await Promise.allSettled([deliveryWorker.close(), cleanupWorker.close()]);
      await Promise.allSettled([
        deliveryConnection.quit(),
        cleanupConnection.quit(),
      ]);
      await disconnectRedis(emitterRedis, logger);
      await disconnectMongo(logger);

      clearTimeout(timer);
      logger.info('Worker shutdown complete.');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during worker shutdown');
      clearTimeout(timer);
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startWorker().catch((err) => {
  console.error('Failed to start worker:', err);
  process.exit(1);
});
