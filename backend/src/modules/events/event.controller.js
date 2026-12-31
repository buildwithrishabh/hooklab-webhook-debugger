import { createError } from '../../lib/errors.js';
import { compareEvents } from '../../lib/eventDiff.js';
import { Endpoint } from '../endpoints/endpoint.model.js';
import { WebhookEvent } from './webhookEvent.model.js';
import { EventTimeline } from './eventTimeline.model.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeEventSummary(event) {
  return {
    id: String(event.id ?? event._id),
    endpointId: String(event.endpointId),
    method: event.method,
    path: event.path,
    contentType: event.contentType ?? null,
    bodySizeBytes: event.bodySizeBytes ?? 0,
    responseStatus: event.responseStatus ?? 200,
    signatureStatus: event.signatureStatus,
    validationStatus: event.validationStatus,
    firstInspectedAt: event.firstInspectedAt ?? null,
    receivedAt: event.receivedAt,
  };
}

function serializeEventDetail(event) {
  return {
    ...serializeEventSummary(event),
    headers: event.headers ?? {},
    query: event.query ?? {},
    rawBody: event.rawBody ?? '',
    parsedBody: event.parsedBody ?? null,
    sourceIp: event.sourceIp ?? null,
    responseMetadata: event.responseMetadata ?? null,
    validationErrors: event.validationErrors ?? [],
    expiresAt: event.expiresAt,
  };
}

function serializeTimelineEntry(entry) {
  return {
    id: String(entry.id ?? entry._id),
    eventId: String(entry.eventId),
    endpointId: String(entry.endpointId),
    type: entry.type,
    message: entry.message,
    metadata: entry.metadata ?? null,
    occurredAt: entry.occurredAt,
  };
}

// ================= LIST ENDPOINT EVENTS =================
export const listEvents = async (req, res, next) => {
    try {
      const { endpointId } = req.params;
      const {
        page,
        limit,
        method,
        validationStatus,
        signatureStatus,
        search,
        from,
        to,
      } = req.query;

      const endpoint = await Endpoint.findOne({
        _id: endpointId,
        ownerId: req.user.id,
      })
        .select('_id')
        .exec();

      if (!endpoint) {
        return next(createError.notFound('Endpoint not found'));
      }

      const filter = {
        endpointId,
        ownerId: req.user.id,
      };

      if (method) filter.method = method;
      if (validationStatus) filter.validationStatus = validationStatus;
      if (signatureStatus) filter.signatureStatus = signatureStatus;

      if (from || to) {
        filter.receivedAt = {};
        if (from) filter.receivedAt.$gte = new Date(from);
        if (to) filter.receivedAt.$lte = new Date(to);
      }

      if (search) {
        const pattern = new RegExp(escapeRegex(search), 'i');
        const orConditions = [{ rawBody: pattern }, { path: pattern }];
        if (/^[0-9a-fA-F]{24}$/.test(search.trim())) {
          orConditions.push({ _id: search.trim() });
        }
        filter.$or = orConditions;
      }

      const skip = (page - 1) * limit;

      const [events, total] = await Promise.all([
        WebhookEvent.find(filter)
          .sort({ receivedAt: -1 })
          .skip(skip)
          .limit(limit)
          .exec(),
        WebhookEvent.countDocuments(filter).exec(),
      ]);

      return res.status(200).json({
        success: true,
        data: events.map(serializeEventSummary),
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

  // ================= GET EVENT DETAIL =================
export const getEvent = async (req, res, next) => {
    try {
      const { eventId } = req.params;
      const now = new Date();

      // Mark firstInspectedAt atomically so the 'inspected' timeline entry is logged once
      let event = await WebhookEvent.findOneAndUpdate(
        { _id: eventId, ownerId: req.user.id, firstInspectedAt: null },
        { $set: { firstInspectedAt: now } },
        { new: true }
      ).exec();

      if (event) {
        await EventTimeline.create({
          eventId: event._id ?? event.id,
          endpointId: event.endpointId,
          type: 'inspected',
          message: 'Event inspected by owner',
          metadata: null,
          occurredAt: now,
          expiresAt: event.expiresAt,
        });
      } else {
        event = await WebhookEvent.findOne({
          _id: eventId,
          ownerId: req.user.id,
        }).exec();
      }

      if (!event) {
        return next(createError.notFound('Event not found'));
      }

      return res.status(200).json({
        success: true,
        data: {
          event: serializeEventDetail(event),
        },
      });
    } catch (error) {
      return next(error);
    }
  };

  // ================= COMPARE TWO EVENTS =================
export const compareEndpointEvents = async (req, res, next) => {
  try {
    const { endpointId } = req.params;
    const { leftId, rightId } = req.query;

    const endpoint = await Endpoint.findOne({
      _id: endpointId,
      ownerId: req.user.id,
    })
      .select('_id')
      .exec();

    if (!endpoint) {
      return next(createError.notFound('Endpoint not found'));
    }

    const [leftEvent, rightEvent] = await Promise.all([
      WebhookEvent.findOne({
        _id: leftId,
        endpointId,
        ownerId: req.user.id,
      }).exec(),
      WebhookEvent.findOne({
        _id: rightId,
        endpointId,
        ownerId: req.user.id,
      }).exec(),
    ]);

    if (!leftEvent || !rightEvent) {
      return next(createError.notFound('One or both events were not found'));
    }

    return res.status(200).json({
      success: true,
      data: compareEvents(leftEvent, rightEvent),
    });
  } catch (error) {
    return next(error);
  }
};

  // ================= GET EVENT TIMELINE =================
export const getEventTimeline = async (req, res, next) => {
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

      const entries = await EventTimeline.find({ eventId })
        .sort({ occurredAt: 1 })
        .exec();

      return res.status(200).json({
        success: true,
        data: entries.map(serializeTimelineEntry),
      });
    } catch (error) {
      return next(error);
    }
  };
