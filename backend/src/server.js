import http from 'node:http';
import { getEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { connectMongo, disconnectMongo, pingMongo } from './config/mongo.js';
import {
  createRedisClient,
  connectRedis,
  disconnectRedis,
  pingRedis,
} from './config/redis.js';
import { createApp } from './app.js';
import { createEndpointCache } from './modules/endpoints/endpoint.cache.js';
import { createRealtimeServer } from './modules/realtime/socket.js';
import { createQueues } from './queues/queues.js';

async function startServer() {
  // 1. Load config (.env) and logger
  const env = getEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, nodeEnv: env.NODE_ENV });

  // 2. Connect to MongoDB and Redis
  const redisClient = createRedisClient(env.REDIS_URL, logger);
  await connectMongo(env.MONGO_URI, logger);
  await connectRedis(redisClient);

  // 3. Create Express app, HTTP server, queues, and attach Socket.IO
  const endpointCache = createEndpointCache({ redis: redisClient, logger });
  const queues = createQueues({ redisUrl: env.REDIS_URL, logger });
  let realtime = null;
  const realtimeProxy = {
    emitWebhookReceived: (endpointId, eventSummary) =>
      realtime?.emitWebhookReceived(endpointId, eventSummary),
  };
  const app = createApp({
    env,
    logger,
    checkMongo: pingMongo,
    checkRedis: () => pingRedis(redisClient),
    endpointCache,
    realtime: realtimeProxy,
    queues,
  });

  // 4. Start listening for HTTP & WebSocket requests
  const server = http.createServer(app);
  realtime = createRealtimeServer({ httpServer: server, env, logger });
  server.listen(env.PORT, env.HOST, () => {
    logger.info(`Server running on http://${env.HOST}:${env.PORT}`);
  });

  // 5. Handle graceful shutdown (Ctrl+C or container stop)
  let isShuttingDown = false;

  async function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info(`${signal} received. Closing server...`);

    // Force exit if cleanup hangs too long
    const timer = setTimeout(() => {
      logger.error('Shutdown timed out. Exiting forcefully.');
      process.exit(1);
    }, env.SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    try {
      await realtime?.close();
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await queues.close();
      await disconnectRedis(redisClient, logger);
      await disconnectMongo(logger);

      clearTimeout(timer);
      logger.info('Shutdown complete.');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      clearTimeout(timer);
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'));   // Ctrl + C
  process.on('SIGTERM', () => shutdown('SIGTERM')); // Docker / host stop

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled Promise Rejection');
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught Exception');
    shutdown('uncaughtException');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
