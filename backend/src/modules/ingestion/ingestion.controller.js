import { createError } from '../../lib/errors.js';
import { endpointCache } from '../endpoints/endpoint.cache.js';
import { emitWebhookReceived } from '../realtime/socket.js';
import { Endpoint } from '../endpoints/endpoint.model.js';
import { WebhookEvent } from '../events/webhookEvent.model.js';
import { EventTimeline } from '../events/eventTimeline.model.js';

function isJsonContentType(contentType) {
  if (!contentType) return false;
  const normalized = contentType.toLowerCase();
  return normalized.includes('application/json') || normalized.includes('+json');
}

function tryParseJson(rawBody, contentType) {
  if (!rawBody || !isJsonContentType(contentType)) {
    return null;
  }
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

// ================= INGEST WEBHOOK =================
export const ingest = async (req, res, next) => {
    const startTime = Date.now();

    try {
      const { slug } = req.params;

      // Redis read-through lookup with MongoDB fallback
      let endpoint = await endpointCache.getBySlug(slug);
      if (!endpoint) {
        const dbEndpoint = await Endpoint.findOne({ slug })
          .select('-signatureConfig.secretEncrypted')
          .exec();

        if (!dbEndpoint) {
          return next(createError.notFound('Webhook endpoint not found'));
        }

        endpoint = dbEndpoint;
        await endpointCache.setBySlug(slug, dbEndpoint);
      }

      if (!endpoint.isEnabled) {
        return next(createError.gone('Webhook endpoint is disabled'));
      }

      const contentType = req.headers['content-type'] || null; // content-type - Request kis format mein aayi hai, woh check kar rahe hain. Example: application/json
      const rawBody = req.rawBody ?? '';
      const bodySizeBytes = req.bodySizeBytes ?? Buffer.byteLength(rawBody, 'utf8');
      const parsedBody = tryParseJson(rawBody, contentType);
      const receivedAt = new Date();
      const retentionDays = endpoint.retentionDays ?? 30;
      const expiresAt = new Date(
        receivedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000
      );
      const processingTimeMs = Date.now() - startTime;
      const endpointId = endpoint._id ?? endpoint.id;

      const event = await WebhookEvent.create({
        endpointId,
        ownerId: endpoint.ownerId,
        method: req.method.toUpperCase(),
        path: req.originalUrl.split('?')[0],
        headers: req.headers,
        query: req.query || {},
        contentType,
        rawBody,
        parsedBody,
        bodySizeBytes,
        sourceIp: req.ip || null,
        responseStatus: 200,
        responseMetadata: {
          processingTimeMs,
          contentType: 'application/json',
        },
        signatureStatus: 'not_configured',
        validationStatus: 'not_configured',
        validationErrors: [],
        firstInspectedAt: null,
        receivedAt,
        expiresAt,
      });

      const eventId = String(event.id ?? event._id);

      await Promise.all([
        Endpoint.findByIdAndUpdate(endpointId, {
          $inc: { eventCount: 1 },
          $set: { lastEventAt: receivedAt },
        }).exec(),
        EventTimeline.create({
          eventId: event._id ?? event.id,
          endpointId,
          type: 'received',
          message: `Received ${event.method} request (${bodySizeBytes} bytes)`,
          metadata: {
            method: event.method,
            bodySizeBytes,
            contentType,
          },
          occurredAt: receivedAt,
          expiresAt,
        }),
      ]);

      emitWebhookReceived(String(endpointId), {
        id: eventId,
        endpointId: String(endpointId),
        method: event.method,
        contentType: event.contentType,
        signatureStatus: event.signatureStatus,
        validationStatus: event.validationStatus,
        receivedAt: event.receivedAt,
        bodySizeBytes: event.bodySizeBytes,
      });

      return res.status(200).json({
        received: true,
        eventId,
      });
    } catch (error) {
      return next(error);
    }
  };
