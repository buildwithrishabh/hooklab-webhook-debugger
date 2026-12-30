import { Emitter } from '@socket.io/redis-emitter';
import {
  connectRedis,
  createRedisConnection,
  disconnectRedis,
} from '../../config/redis.js';

let emitterRedis = null;
let ioEmitter = null;

export async function initDeliveryEmitter() {
  if (ioEmitter) {
    return ioEmitter;
  }
  emitterRedis = createRedisConnection();
  await connectRedis(emitterRedis);
  ioEmitter = new Emitter(emitterRedis);
  return ioEmitter;
}

export function emitDeliveryUpdated(endpointId, deliverySummary) {
  ioEmitter?.of('/ws').to(`endpoint:${endpointId}`).emit('delivery:updated', deliverySummary);
}

export async function closeDeliveryEmitter() {
  if (!emitterRedis) {
    return;
  }
  const client = emitterRedis;
  emitterRedis = null;
  ioEmitter = null;
  await disconnectRedis(client);
}
