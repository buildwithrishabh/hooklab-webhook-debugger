import { pingMongo } from '../../config/mongo.js';
import { pingRedis } from '../../config/redis.js';
import { createError } from '../../lib/errors.js';
import { getQueueStats } from '../../queues/queues.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { User } from '../auth/user.model.js';
import { Delivery } from '../deliveries/delivery.model.js';
import { Endpoint } from '../endpoints/endpoint.model.js';
import { WebhookEvent } from '../events/webhookEvent.model.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeAdminUser(user) {
  return {
    id: String(user.id ?? user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isSuspended: user.isSuspended,
    suspendedReason: user.suspendedReason ?? null,
    suspendedAt: user.suspendedAt ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

// ================= PLATFORM STATS =================
export async function getAdminStats(_req, res, next) {
  try {
    const since24h = new Date(Date.now() - DAY_MS);

    const [
      totalUsers,
      suspendedUsers,
      totalEndpoints,
      totalEvents,
      eventsLast24h,
      totalDeliveries,
      deliveriesLast24h,
      failedDeliveries,
    ] = await Promise.all([
      User.countDocuments().exec(),
      User.countDocuments({ isSuspended: true }).exec(),
      Endpoint.countDocuments().exec(),
      WebhookEvent.countDocuments().exec(),
      WebhookEvent.countDocuments({ receivedAt: { $gte: since24h } }).exec(),
      Delivery.countDocuments().exec(),
      Delivery.countDocuments({ createdAt: { $gte: since24h } }).exec(),
      Delivery.countDocuments({ status: 'failed' }).exec(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        users: {
          total: totalUsers,
          active: totalUsers - suspendedUsers,
          suspended: suspendedUsers,
        },
        endpoints: {
          total: totalEndpoints,
        },
        events: {
          total: totalEvents,
          last24h: eventsLast24h,
        },
        deliveries: {
          total: totalDeliveries,
          last24h: deliveriesLast24h,
          failed: failedDeliveries,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

// ================= LIST USERS =================
export async function listUsers(req, res, next) {
  try {
    const { page, limit, search, isSuspended } = req.query;
    const filter = {};

    if (typeof isSuspended === 'boolean') {
      filter.isSuspended = isSuspended;
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-passwordHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      User.countDocuments(filter).exec(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        users: users.map(serializeAdminUser),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

// ================= SUSPEND / REACTIVATE USER =================
export async function updateUserSuspension(req, res, next) {
  try {
    const { userId } = req.params;
    const { isSuspended, reason } = req.body;

    if (isSuspended && String(req.user.id) === String(userId)) {
      return next(createError.badRequest('You cannot suspend your own account'));
    }

    const update = isSuspended
      ? {
          isSuspended: true,
          suspendedReason: reason ?? null,
          suspendedAt: new Date(),
        }
      : {
          isSuspended: false,
          suspendedReason: null,
          suspendedAt: null,
        };

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: update },
      { new: true }
    )
      .select('-passwordHash')
      .exec();

    if (!user) {
      return next(createError.notFound('User not found'));
    }

    if (isSuspended) {
      await RefreshToken.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      ).exec();
    }

    return res.status(200).json({
      success: true,
      data: {
        user: serializeAdminUser(user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

// ================= INTERNAL HEALTH =================
export async function getAdminHealth(_req, res) {
  const [mongodb, redis, queues] = await Promise.all([
    pingMongo(),
    pingRedis(),
    getQueueStats()
      .then((stats) => ({ status: 'up', ...stats }))
      .catch((err) => ({
        status: 'unavailable',
        error: err?.message || 'Failed to read queue stats',
      })),
  ]);

  const isReady = mongodb.status === 'up' && redis.status === 'up';

  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      status: isReady ? 'ready' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      checks: { mongodb, redis },
      queues,
      timestamp: new Date().toISOString(),
    },
  });
}
