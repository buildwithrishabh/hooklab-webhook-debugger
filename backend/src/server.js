import http from 'node:http';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { connectMongo, disconnectMongo } from './config/mongo.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { app } from './app.js';
import {
  attachRedisAdapter,
  closeRealtimeServer,
  initRealtimeServer,
} from './modules/realtime/socket.js';
import { closeQueues } from './queues/queues.js';

async function startServer() {
  // 1. Load config (.env)
  const env = getEnv();

  // 2. Connect to MongoDB and Redis
  await connectMongo();
  await connectRedis();

  // 3. Create HTTP server and attach Socket.IO + Redis adapter for cross-process worker events
  const server = http.createServer(app);
  initRealtimeServer(server);
  await attachRedisAdapter();
  server.listen(env.PORT, env.HOST, () => {
    logger.info(`Server running on http://${env.HOST}:${env.PORT}`);
  });

  // 4. Handle graceful shutdown (Ctrl+C or container stop)
  let isShuttingDown = false;

  async function shutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info(`${signal} received. Closing server...`);

    const timer = setTimeout(() => {
      logger.error('Shutdown timed out. Exiting forcefully.');
      process.exit(1);
    }, env.SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    try {
      await closeRealtimeServer();
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await closeQueues();
      await disconnectRedis();
      await disconnectMongo();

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
