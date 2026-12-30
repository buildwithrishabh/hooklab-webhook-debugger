// Publishes Socket.IO events from worker processes via Redis (no WebSocket server needed here).
import { Emitter } from '@socket.io/redis-emitter';
import {
  connectRedis,
  createRedisConnection,
  disconnectRedis,
} from '../../config/redis.js';

// Shared Redis client and Socket.IO emitter instance (lazily initialized).
let emitterRedis = null;
let ioEmitter = null;

// Creates and connects the Redis-backed emitter once, reusing it on subsequent calls.
export async function initDeliveryEmitter() {
  if (ioEmitter) {
    return ioEmitter;
  }
  emitterRedis = createRedisConnection();
  await connectRedis(emitterRedis);
  ioEmitter = new Emitter(emitterRedis);
  return ioEmitter;
}

// Broadcasts a 'delivery:updated' event to clients subscribed to the endpoint's room on '/ws'.
export function emitDeliveryUpdated(endpointId, deliverySummary) {
  ioEmitter?.of('/ws').to(`endpoint:${endpointId}`).emit('delivery:updated', deliverySummary);
}

// Clears references and disconnects the Redis client during shutdown.
export async function closeDeliveryEmitter() {
  if (!emitterRedis) {
    return;
  }
  const client = emitterRedis;
  emitterRedis = null;
  ioEmitter = null;
  await disconnectRedis(client);
}
