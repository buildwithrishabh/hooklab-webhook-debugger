import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getEnv } from '../../config/env.js';
import { createError } from '../../lib/errors.js';
import { validateReplayUrl } from '../../lib/ssrfGuard.js';
import { enqueueDelivery } from '../../queues/queues.js';
import { Endpoint } from '../endpoints/endpoint.model.js';
import { WebhookEvent } from '../events/webhookEvent.model.js';
import { EventTimeline } from '../events/eventTimeline.model.js';
import { Delivery } from './delivery.model.js';

function serializeDeliverySummary(delivery) {
  return {
    id: String(delivery.id ?? delivery._id),
    eventId: String(delivery.eventId),
    endpointId: String(delivery.endpointId),
    targetUrl: delivery.targetUrl,
    idempotencyKey: delivery.idempotencyKey,
    status: delivery.status,
    attemptCount: delivery.attemptCount ?? 0,
    maxAttempts: delivery.maxAttempts ?? 3,
    lastStatusCode: delivery.lastStatusCode ?? null,
    lastDurationMs: delivery.lastDurationMs ?? null,
    completedAt: delivery.completedAt ?? null,
    createdAt: delivery.createdAt,
  };
}

function serializeDeliveryDetail(delivery) {
  return {
    ...serializeDeliverySummary(delivery),
    attempts: delivery.attempts ?? [],
    bullJobId: delivery.bullJobId ?? null,
    updatedAt: delivery.updatedAt,
    expiresAt: delivery.expiresAt,
  };
}

// ================= REPLAY EVENT =================
export const replayEvent = async (req, res, next) => {
  const env = getEnv();
    try {
      const { eventId } = req.params;

      const event = await WebhookEvent.findOne({
        _id: eventId,
        ownerId: req.user.id,
      }).exec();

      if (!event) {
        return next(createError.notFound('Event not found'));
      }

      const endpoint = await Endpoint.findOne({
        _id: event.endpointId,
        ownerId: req.user.id,
      })
        .select('_id destinationUrl retentionDays')
        .exec();

      if (!endpoint) {
        return next(createError.notFound('Endpoint not found'));
      }

      const rawTargetUrl = req.body?.targetUrl || endpoint.destinationUrl;
      if (!rawTargetUrl) {
        return next(
          createError.badRequest(
            'A targetUrl is required (or configure destinationUrl on the endpoint)'
          )
        );
      }

      const targetUrl = await validateReplayUrl(rawTargetUrl, {
        allowLocalTargets: env.ALLOW_LOCAL_REPLAY_TARGETS,
      });

      const headerKey = req.headers['idempotency-key'];
      const idempotencyKey =
        typeof headerKey === 'string' && headerKey.trim()
          ? headerKey.trim().slice(0, 128)
          : `replay-${eventId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      const now = new Date();
      const retentionDays = endpoint.retentionDays ?? 30;
      const expiresAt = new Date(
        now.getTime() + retentionDays * 24 * 60 * 60 * 1000
      );

      let delivery;
      try {
        delivery = await Delivery.create({
          eventId: event._id ?? event.id,
          endpointId: endpoint._id ?? endpoint.id,
          ownerId: req.user.id,
          targetUrl,
          idempotencyKey,
          status: 'queued',
          attemptCount: 0,
          maxAttempts: 3,
          attempts: [],
          expiresAt,
        });
      } catch (err) {
        if (err?.code === 11000) {
          const existing = await Delivery.findOne({
            endpointId: endpoint._id ?? endpoint.id,
            idempotencyKey,
          })
            .select('_id')
            .exec();
          return next(
            createError.conflict('Duplicate replay request (idempotency key already used)', {
              deliveryId: existing ? String(existing._id ?? existing.id) : null,
              idempotencyKey,
            })
          );
        }
        throw err;
      }

      const deliveryId = String(delivery.id ?? delivery._id);
      let bullJobId;
      try {
        bullJobId = await enqueueDelivery({
          deliveryId,
          eventId: String(event._id ?? event.id),
          endpointId: String(endpoint._id ?? endpoint.id),
          targetUrl,
        });
      } catch (enqueueErr) {
        // Roll back the queued delivery record so the idempotency key can be retried cleanly
        await Delivery.findByIdAndDelete(deliveryId).exec().catch(() => {});
        throw enqueueErr;
      }

      if (bullJobId) {
        await Delivery.findByIdAndUpdate(deliveryId, {
          $set: { bullJobId },
        }).exec();
      }

      await EventTimeline.create({
        eventId: event._id ?? event.id,
        endpointId: endpoint._id ?? endpoint.id,
        type: 'replay_queued',
        message: `Replay queued to ${targetUrl}`,
        metadata: { deliveryId, targetUrl, idempotencyKey },
        occurredAt: now,
        expiresAt,
      });

      return res.status(202).json({
        success: true,
        data: {
          deliveryId,
          eventId: String(event._id ?? event.id),
          targetUrl,
          status: 'queued',
          idempotencyKey,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LIST EVENT DELIVERIES =================
export const listEventDeliveries = async (req, res, next) => {
    try {
      const { eventId } = req.params;

      const event = await WebhookEvent.findOne({
        _id: eventId,
        ownerId: req.user.id,
      })
        .select('_id')
        .exec();

      if (!event) {
        return next(createError.notFound('Event not found'));
      }

      const deliveries = await Delivery.find({
        eventId,
        ownerId: req.user.id,
      })
        .sort({ createdAt: -1 })
        .exec();

      return res.status(200).json({
        success: true,
        data: deliveries.map(serializeDeliverySummary),
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= LIST ENDPOINT DELIVERIES =================
export const listEndpointDeliveries = async (req, res, next) => {
    try {
      const { endpointId } = req.params;
      const { page, limit, status } = req.query;

      const endpoint = await Endpoint.findOne({
        _id: endpointId,
        ownerId: req.user.id,
      })
        .select('_id')
        .exec();

      if (!endpoint) {
        return next(createError.notFound('Endpoint not found'));
      }

      const filter = { endpointId, ownerId: req.user.id };
      if (status) filter.status = status;

      const skip = (page - 1) * limit;
      const [deliveries, total] = await Promise.all([
        Delivery.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .exec(),
        Delivery.countDocuments(filter).exec(),
      ]);

      return res.status(200).json({
        success: true,
        data: deliveries.map(serializeDeliverySummary),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= BATCH REPLAY FAILED DELIVERIES =================
export const replayFailedDeliveries = async (req, res, next) => {
  const env = getEnv();
  try {
    const { endpointId } = req.params;
    const limit = Math.min(req.body?.limit ?? 25, 25);

    const endpoint = await Endpoint.findOne({
      _id: endpointId,
      ownerId: req.user.id,
    })
      .select('_id destinationUrl retentionDays')
      .exec();

    if (!endpoint) {
      return next(createError.notFound('Endpoint not found'));
    }

    const rawTargetUrl = req.body?.targetUrl || endpoint.destinationUrl;
    if (!rawTargetUrl) {
      return next(
        createError.badRequest(
          'A targetUrl is required (or configure destinationUrl on the endpoint)'
        )
      );
    }

    const targetUrl = await validateReplayUrl(rawTargetUrl, {
      allowLocalTargets: env.ALLOW_LOCAL_REPLAY_TARGETS,
    });

    // Aggregate unique failed eventIds directly so repeated failures on one event cannot starve the batch limit
    const endpointObjectId = mongoose.Types.ObjectId.isValid(endpointId)
      ? new mongoose.Types.ObjectId(endpointId)
      : endpointId;
    const ownerObjectId = mongoose.Types.ObjectId.isValid(req.user.id)
      ? new mongoose.Types.ObjectId(req.user.id)
      : req.user.id;

    const failedGroups = await Delivery.aggregate([
      {
        $match: {
          endpointId: endpointObjectId,
          ownerId: ownerObjectId,
          status: 'failed',
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$eventId',
          latestFailedAt: { $first: '$createdAt' },
        },
      },
      { $sort: { latestFailedAt: -1 } },
      { $limit: limit },
    ]).exec();

    const uniqueEventIds = failedGroups.map((group) => String(group._id));

    const now = new Date();
    const retentionDays = endpoint.retentionDays ?? 30;
    const expiresAt = new Date(
      now.getTime() + retentionDays * 24 * 60 * 60 * 1000
    );

    const queued = [];
    for (const evId of uniqueEventIds) {
      const event = await WebhookEvent.findOne({
        _id: evId,
        endpointId,
        ownerId: req.user.id,
      })
        .select('_id')
        .exec();
      if (!event) continue;

      const idempotencyKey = `batch-replay-${evId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const delivery = await Delivery.create({
        eventId: event._id ?? event.id,
        endpointId: endpoint._id ?? endpoint.id,
        ownerId: req.user.id,
        targetUrl,
        idempotencyKey,
        status: 'queued',
        attemptCount: 0,
        maxAttempts: 3,
        attempts: [],
        expiresAt,
      });

      const deliveryId = String(delivery.id ?? delivery._id);
      let bullJobId;
      try {
        bullJobId = await enqueueDelivery({
          deliveryId,
          eventId: String(event._id ?? event.id),
          endpointId: String(endpoint._id ?? endpoint.id),
          targetUrl,
        });
      } catch (enqueueErr) {
        await Delivery.findByIdAndDelete(deliveryId).exec().catch(() => {});
        throw enqueueErr;
      }

      if (bullJobId) {
        await Delivery.findByIdAndUpdate(deliveryId, {
          $set: { bullJobId },
        }).exec();
      }

      await EventTimeline.create({
        eventId: event._id ?? event.id,
        endpointId: endpoint._id ?? endpoint.id,
        type: 'replay_queued',
        message: `Batch replay queued to ${targetUrl}`,
        metadata: { deliveryId, targetUrl, idempotencyKey, batch: true },
        occurredAt: now,
        expiresAt,
      });

      queued.push({
        deliveryId,
        eventId: String(event._id ?? event.id),
        targetUrl,
        status: 'queued',
        idempotencyKey,
      });
    }

    return res.status(202).json({
      success: true,
      data: {
        queuedCount: queued.length,
        deliveries: queued,
      },
    });
  } catch (error) {
    return next(error);
  }
};

  // ================= GET DELIVERY DETAIL =================
export const getDelivery = async (req, res, next) => {
    try {
      const delivery = await Delivery.findOne({
        _id: req.params.deliveryId,
        ownerId: req.user.id,
      }).exec();

      if (!delivery) {
        return next(createError.notFound('Delivery not found'));
      }

      return res.status(200).json({
        success: true,
        data: {
          delivery: serializeDeliveryDetail(delivery),
        },
      });
    } catch (error) {
      return next(error);
    }
  };
