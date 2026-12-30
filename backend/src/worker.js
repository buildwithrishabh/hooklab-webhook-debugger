import { Worker } from 'bullmq';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { connectMongo, disconnectMongo } from './config/mongo.js';
import {
  CLEANUP_QUEUE_NAME,
  DELIVERY_QUEUE_NAME,
  createBullRedisConnection,
} from './queues/queues.js';
import {
  closeDeliveryEmitter,
  initDeliveryEmitter,
} from './modules/realtime/workerEmitter.js';
import {
  processCleanupJob,
  processDeliveryJob,
} from './modules/deliveries/delivery.processor.js';

async function startWorker() {
  const env = getEnv();

  await connectMongo();
  await initDeliveryEmitter();

  const deliveryConnection = createBullRedisConnection();
  const cleanupConnection = createBullRedisConnection();

  const deliveryWorker = new Worker(
    DELIVERY_QUEUE_NAME,
    (job) => processDeliveryJob(job),
    {
      connection: deliveryConnection,
      concurrency: env.WORKER_CONCURRENCY,
    }
  );

  const cleanupWorker = new Worker(
    CLEANUP_QUEUE_NAME,
    (job) => processCleanupJob(job),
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
      await closeDeliveryEmitter();
      await disconnectMongo();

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
