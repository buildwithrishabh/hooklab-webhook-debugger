import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { getEnv } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import {
  connectRedis,
  createRedisConnection,
  disconnectRedis,
} from '../../config/redis.js';
import { verifyAccessToken } from '../../lib/jwt.js';
import { User } from '../auth/user.model.js';
import { Endpoint } from '../endpoints/endpoint.model.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

let io = null;
let ws = null;
let adapterPubClient = null;
let adapterSubClient = null;

export function initRealtimeServer(httpServer) {
  const env = getEnv();
  const allowedOrigins = new Set(env.CORS_ORIGIN);

  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
  });

  ws = io.of('/ws');

  // JWT handshake auth matching HTTP authenticate middleware
  ws.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAccessToken(token, env.JWT_ACCESS_SECRET);
      const user = await User.findById(decoded.sub).select('-passwordHash').exec();

      if (!user) {
        return next(new Error('User account no longer exists'));
      }

      if (user.isSuspended) {
        return next(new Error('Account is suspended'));
      }

      socket.data.user = {
        id: String(user.id ?? user._id),
        role: user.role,
      };

      return next();
    } catch {
      return next(new Error('Invalid or expired access token'));
    }
  });

  ws.on('connection', (socket) => {
    socket.on('endpoint:join', async (payload = {}, ack) => {
      try {
        const endpointId = String(payload.endpointId || '');
        if (!OBJECT_ID_REGEX.test(endpointId)) {
          ack?.({ ok: false, error: 'Invalid endpoint identifier' });
          return;
        }

        const endpoint = await Endpoint.findOne({
          _id: endpointId,
          ownerId: socket.data.user.id,
        })
          .select('_id')
          .exec();

        if (!endpoint) {
          ack?.({ ok: false, error: 'Endpoint not found' });
          return;
        }

        const room = `endpoint:${endpointId}`;
        await socket.join(room);
        ack?.({ ok: true, room });
      } catch (err) {
        logger.warn({ err }, 'Socket endpoint:join failed');
        ack?.({ ok: false, error: 'Failed to join endpoint room' });
      }
    });

    socket.on('endpoint:leave', async (payload = {}, ack) => {
      const endpointId = String(payload.endpointId || '');
      if (endpointId) {
        await socket.leave(`endpoint:${endpointId}`);
      }
      ack?.({ ok: true });
    });
  });

  return { io, ws };
}

export async function attachRedisAdapter() {
  if (!io || adapterPubClient || adapterSubClient) {
    return;
  }

  const pubClient = createRedisConnection();
  const subClient = pubClient.duplicate();
  subClient.on('error', (error) => logger.error({ err: error }, 'Redis adapter sub error'));

  await Promise.all([connectRedis(pubClient), connectRedis(subClient)]);

  io.adapter(createAdapter(pubClient, subClient));
  adapterPubClient = pubClient;
  adapterSubClient = subClient;
  logger.info('Socket.IO Redis adapter attached');
}

export function emitWebhookReceived(endpointId, eventSummary) {
  ws?.to(`endpoint:${endpointId}`).emit('webhook:received', eventSummary);
}

export function emitDeliveryUpdated(endpointId, deliverySummary) {
  ws?.to(`endpoint:${endpointId}`).emit('delivery:updated', deliverySummary);
}

export async function closeRealtimeServer() {
  const pub = adapterPubClient;
  const sub = adapterSubClient;
  adapterPubClient = null;
  adapterSubClient = null;

  if (io) {
    const serverToClose = io;
    io = null;
    ws = null;
    await new Promise((resolve) => {
      serverToClose.close(() => resolve());
    });
  }

  await Promise.allSettled([
    pub ? disconnectRedis(pub) : Promise.resolve(),
    sub ? disconnectRedis(sub) : Promise.resolve(),
  ]);
}
