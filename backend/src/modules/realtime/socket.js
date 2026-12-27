import { Server } from 'socket.io';
import { verifyAccessToken } from '../../lib/jwt.js';
import { User } from '../auth/user.model.js';
import { Endpoint } from '../endpoints/endpoint.model.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function createRealtimeServer({ httpServer, env, logger }) {
  const allowedOrigins = new Set(env.CORS_ORIGIN);

  const io = new Server(httpServer, {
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

  const ws = io.of('/ws');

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
        logger?.warn({ err }, 'Socket endpoint:join failed');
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

  const emitWebhookReceived = (endpointId, eventSummary) => {
    ws.to(`endpoint:${endpointId}`).emit('webhook:received', eventSummary);
  };

  const emitDeliveryUpdated = (endpointId, deliverySummary) => {
    ws.to(`endpoint:${endpointId}`).emit('delivery:updated', deliverySummary);
  };

  const close = () =>
    new Promise((resolve) => {
      io.close(() => resolve());
    });

  return {
    io,
    ws,
    emitWebhookReceived,
    emitDeliveryUpdated,
    close,
  };
}
