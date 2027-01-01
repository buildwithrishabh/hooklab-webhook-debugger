import { getEnv } from '../../config/env.js';
import { createError } from '../../lib/errors.js';
import { verifyWebhookSignature } from '../../lib/hmac.js';
import { validateWebhookPayload } from '../../lib/payloadValidator.js';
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

      // Redis read-through lookup with MongoDB fallback (keeps secretEncrypted internally for HMAC verification)
      let endpoint = await endpointCache.getBySlug(slug);
      if (!endpoint) {
        const dbEndpoint = await Endpoint.findOne({ slug }).exec();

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
      const isJson = isJsonContentType(contentType);
      const parsedBody = tryParseJson(rawBody, contentType);
      const receivedAt = new Date();
      const retentionDays = endpoint.retentionDays ?? 30;
      const expiresAt = new Date(
        receivedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000
      );
      const processingTimeMs = Date.now() - startTime;
      const endpointId = endpoint._id ?? endpoint.id;

      // HMAC signature verification (never drops event — records status)
      const sigResult = verifyWebhookSignature({
        rawBodyBuffer: req.rawBodyBuffer,
        rawBody,
        headers: req.headers,
        signatureConfig: endpoint.signatureConfig,
        encryptionKey: getEnv().SECRET_ENCRYPTION_KEY,
      });

      // JSON payload rule validation (never drops event — records status & errors)
      const validationResult = validateWebhookPayload({
        parsedBody,
        isJson: isJson && parsedBody !== null,
        validationRules: endpoint.validationRules,
      });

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
        signatureStatus: sigResult.status,
        validationStatus: validationResult.status,
        validationErrors: validationResult.errors,
        firstInspectedAt: null,
        receivedAt,
        expiresAt,
      });

      const eventId = String(event.id ?? event._id);

      const timelineWrites = [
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
      ];

      if (sigResult.status === 'valid' || sigResult.status === 'invalid' || sigResult.status === 'missing') {
        timelineWrites.push(
          EventTimeline.create({
            eventId: event._id ?? event.id,
            endpointId,
            type: sigResult.status === 'valid' ? 'signature_verified' : 'signature_failed',
            message: sigResult.message,
            metadata: { signatureStatus: sigResult.status },
            occurredAt: receivedAt,
            expiresAt,
          })
        );
      }

      if (validationResult.status === 'valid' || validationResult.status === 'invalid') {
        timelineWrites.push(
          EventTimeline.create({
            eventId: event._id ?? event.id,
            endpointId,
            type: validationResult.status === 'valid' ? 'validated' : 'validation_failed',
            message:
              validationResult.status === 'valid'
                ? 'Payload passed all validation rules'
                : `Payload failed ${validationResult.errors.length} validation rule(s)`,
            metadata: {
              validationStatus: validationResult.status,
              errorCount: validationResult.errors.length,
            },
            occurredAt: receivedAt,
            expiresAt,
          })
        );
      }

      await Promise.all([
        Endpoint.findByIdAndUpdate(endpointId, {
          $inc: { eventCount: 1 },
          $set: { lastEventAt: receivedAt },
        }).exec(),
        ...timelineWrites,
      ]);

      emitWebhookReceived(String(endpointId), {
        id: eventId,
        endpointId: String(endpointId),
        method: event.method,
        path: event.path,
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
