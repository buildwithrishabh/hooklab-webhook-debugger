import Redis from 'ioredis';
import { getEnv } from './env.js';
import { logger } from './logger.js';

// ================= REDIS CLIENT =================
export function createRedisConnection() {
  const env = getEnv();
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    retryStrategy(times) {
      if (times > 5) {
        return null;
      }
      return Math.min(times * 200, 2000);
    },
  });

  client.on('connect', () => logger.info('Redis connecting...'));
  client.on('ready', () => logger.info('Redis connected and ready'));
  client.on('error', (error) => logger.error({ err: error }, 'Redis error'));
  client.on('close', () => logger.info('Redis connection closed.'));

  return client;
}

let cachedRedisClient = null;

export function getRedisClient() {
  if (!cachedRedisClient) {
    cachedRedisClient = createRedisConnection();
  }
  return cachedRedisClient;
}

// ================= CONNECT / DISCONNECT =================
export async function connectRedis(client = getRedisClient()) {
  if (client.status === 'ready' || client.status === 'connecting') {
    return client;
  }
  await client.connect();
  return client;
}

export async function disconnectRedis(client = cachedRedisClient) {
  if (!client || client.status === 'end') {
    return;
  }
  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
  logger.info('Redis connection closed.');
}

// ================= HEALTH CHECK =================
export async function pingRedis() {
  const client = cachedRedisClient;
  if (!client || client.status !== 'ready') {
    return { status: 'down', state: client?.status ?? 'uninitialized' };
  }

  try {
    const pong = await client.ping();
    return pong === 'PONG'
      ? { status: 'up', state: 'ready' }
      : { status: 'down', state: `unexpected:${pong}` };
  } catch (error) {
    return { status: 'down', state: 'error', error: error.message };
  }
}
