import { performance } from 'node:perf_hooks';
import { UnrecoverableError } from 'bullmq';
import { getEnv } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { validateReplayUrl } from '../../lib/ssrfGuard.js';
import { emitDeliveryUpdated } from '../realtime/workerEmitter.js';
import { WebhookEvent } from '../events/webhookEvent.model.js';
import { EventTimeline } from '../events/eventTimeline.model.js';
import { Delivery } from './delivery.model.js';

// Max 4KB response body store karte hain
const MAX_RESPONSE_SNIPPET_BYTES = 4096;

// Auto-managed/hop-by-hop headers forward nahi karte
const HOP_BY_HOP_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'accept-encoding',
]);

// Headers clean karke HookLab replay headers add karta hai
function buildOutboundHeaders(event, { deliveryId, eventId, attemptNumber }) {
  const headers = {};
  const sourceHeaders = event.headers || {};

  for (const [key, value] of Object.entries(sourceHeaders)) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || value === undefined || value === null) {
      continue;
    }
    headers[lower] = Array.isArray(value) ? value.join(', ') : String(value);
  }

  headers['x-hooklab-replay'] = 'true';
  headers['x-hooklab-event-id'] = String(eventId);
  headers['x-hooklab-delivery-id'] = String(deliveryId);
  headers['x-hooklab-attempt'] = String(attemptNumber);

  return headers;
}

// Response body ko 4KB tak truncate karta hai
function truncateSnippet(text) {
  if (!text) return null;
  const buf = Buffer.from(text, 'utf8');
  if (buf.length <= MAX_RESPONSE_SNIPPET_BYTES) return text;
  return buf.subarray(0, MAX_RESPONSE_SNIPPET_BYTES).toString('utf8');
}

// Retryable errors: 5xx, 408, 429
function isRetryableStatus(status) {
  return status >= 500 || status === 408 || status === 429;
}

// WebSocket update ke liye lightweight payload
function serializeDeliverySummary(delivery) {
  return {
    deliveryId: String(delivery._id ?? delivery.id),
    eventId: String(delivery.eventId),
    endpointId: String(delivery.endpointId),
    status: delivery.status,
    lastStatusCode: delivery.lastStatusCode ?? null,
    lastDurationMs: delivery.lastDurationMs ?? null,
    attemptCount: delivery.attemptCount ?? 0,
  };
}

// ================= DELIVERY JOB PROCESSOR =================
// Worker mein 'deliver-event' job execute karta hai
export async function processDeliveryJob(job) {
  const env = getEnv();
  const { deliveryId, eventId, endpointId, targetUrl } = job.data;

  // 1. Missing ya already succeeded ho to skip
  const delivery = await Delivery.findById(deliveryId).exec();
  if (!delivery || delivery.status === 'succeeded') {
    return { skipped: true };
  }

  // 2. Event delete ho gaya to fail + no retry
  const event = await WebhookEvent.findById(eventId).exec();
  if (!event) {
    const now = new Date();
    const failed = await Delivery.findByIdAndUpdate(
      deliveryId,
      { $set: { status: 'failed', completedAt: now } },
      { new: true }
    ).exec();
    if (failed) {
      emitDeliveryUpdated(String(endpointId), serializeDeliverySummary(failed));
    }
    throw new UnrecoverableError('Source webhook event no longer exists');
  }

  // 3. Status 'in_progress' mark karo
  await Delivery.findByIdAndUpdate(deliveryId, {
    $set: { status: 'in_progress' },
  }).exec();

  const attemptNumber = (delivery.attemptCount ?? 0) + 1;
  const maxAttempts = job.opts?.attempts ?? delivery.maxAttempts ?? 3;
  const isFinalAttempt = attemptNumber >= maxAttempts;

  // 4. Dobara SSRF check (DNS rebinding defense)
  try {
    await validateReplayUrl(targetUrl, {
      allowLocalTargets: env.ALLOW_LOCAL_REPLAY_TARGETS,
    });
  } catch (err) {
    const now = new Date();
    const attempt = {
      attemptNumber,
      responseStatus: null,
      durationMs: 0,
      responseHeaders: null,
      responseBodySnippet: null,
      errorMessage: err.message,
      attemptedAt: now,
    };

    const updated = await Delivery.findByIdAndUpdate(
      deliveryId,
      {
        $push: { attempts: attempt },
        $set: {
          status: 'failed',
          attemptCount: attemptNumber,
          lastStatusCode: null,
          lastDurationMs: 0,
          completedAt: now,
        },
      },
      { new: true }
    ).exec();

    await EventTimeline.create({
      eventId,
      endpointId,
      type: 'delivery_failed',
      message: `Replay blocked: ${err.message}`,
      metadata: { deliveryId, attemptNumber, reason: 'SSRF_BLOCKED' },
      occurredAt: now,
      expiresAt: delivery.expiresAt,
    });

    if (updated) {
      emitDeliveryUpdated(String(endpointId), serializeDeliverySummary(updated));
    }
    throw new UnrecoverableError(err.message);
  }

  // 5. Outbound HTTP replay bhejo
  const method = (event.method || 'POST').toUpperCase();
  const canHaveBody = method !== 'GET' && method !== 'HEAD';
  const headers = buildOutboundHeaders(event, { deliveryId, eventId, attemptNumber });
  const timeoutMs = env.DELIVERY_TIMEOUT_MS ?? 10_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  let responseStatus = null;
  let responseHeaders = null;
  let responseBodySnippet = null;
  let errorMessage = null;

  try {
    // redirect: 'error' taaki redirect se SSRF na ho
    const response = await fetch(targetUrl, {
      method,
      headers,
      body: canHaveBody ? event.rawBody || '' : undefined,
      redirect: 'error',
      signal: controller.signal,
    });

    responseStatus = response.status;
    responseHeaders = Object.fromEntries(response.headers.entries());
    const rawResponseText = await response.text();
    responseBodySnippet = truncateSnippet(rawResponseText);

    // 2xx -> succeeded
    if (responseStatus >= 200 && responseStatus < 300) {
      const durationMs = Math.round(performance.now() - start);
      const now = new Date();
      const updated = await Delivery.findByIdAndUpdate(
        deliveryId,
        {
          $push: {
            attempts: {
              attemptNumber,
              responseStatus,
              durationMs,
              responseHeaders,
              responseBodySnippet,
              errorMessage: null,
              attemptedAt: now,
            },
          },
          $set: {
            status: 'succeeded',
            attemptCount: attemptNumber,
            lastStatusCode: responseStatus,
            lastDurationMs: durationMs,
            completedAt: now,
          },
        },
        { new: true }
      ).exec();

      await EventTimeline.create({
        eventId,
        endpointId,
        type: 'delivery_succeeded',
        message: `Replay succeeded with HTTP ${responseStatus} (${durationMs}ms)`,
        metadata: { deliveryId, statusCode: responseStatus, durationMs, attemptNumber },
        occurredAt: now,
        expiresAt: delivery.expiresAt,
      });

      if (updated) {
        emitDeliveryUpdated(String(endpointId), serializeDeliverySummary(updated));
      }
      return { succeeded: true, statusCode: responseStatus, durationMs };
    }

    errorMessage = `Target responded with HTTP ${responseStatus}`;
  } catch (err) {
    errorMessage =
      err?.name === 'AbortError'
        ? `Request timed out after ${timeoutMs}ms`
        : err?.message || 'Outbound delivery failed';
  } finally {
    clearTimeout(timer);
  }

  // 6. Retry ya permanent fail decide karo
  const durationMs = Math.round(performance.now() - start);
  const now = new Date();
  const nonRetryable = responseStatus !== null && !isRetryableStatus(responseStatus);
  const markFailed = nonRetryable || isFinalAttempt;

  const updated = await Delivery.findByIdAndUpdate(
    deliveryId,
    {
      $push: {
        attempts: {
          attemptNumber,
          responseStatus,
          durationMs,
          responseHeaders,
          responseBodySnippet,
          errorMessage,
          attemptedAt: now,
        },
      },
      $set: {
        status: markFailed ? 'failed' : 'queued',
        attemptCount: attemptNumber,
        lastStatusCode: responseStatus,
        lastDurationMs: durationMs,
        ...(markFailed ? { completedAt: now } : {}),
      },
    },
    { new: true }
  ).exec();

  await EventTimeline.create({
    eventId,
    endpointId,
    type: markFailed ? 'delivery_failed' : 'delivery_attempted',
    message: markFailed
      ? `Replay failed on attempt ${attemptNumber}: ${errorMessage}`
      : `Attempt ${attemptNumber} failed (${errorMessage}); retry scheduled`,
    metadata: { deliveryId, statusCode: responseStatus, durationMs, attemptNumber },
    occurredAt: now,
    expiresAt: delivery.expiresAt,
  });

  if (updated) {
    emitDeliveryUpdated(String(endpointId), serializeDeliverySummary(updated));
  }

  logger.warn(
    { deliveryId, endpointId, attemptNumber, responseStatus, errorMessage },
    'Replay delivery attempt failed'
  );

  // No retry on 4xx (except 408/429)
  if (nonRetryable) {
    throw new UnrecoverableError(errorMessage);
  }

  // Normal Error -> BullMQ retry karega
  throw new Error(errorMessage);
}

// ================= CLEANUP JOB PROCESSOR =================
// Deleted endpoint ka saara data parallel mein hataata hai
export async function processCleanupJob(job) {
  const { endpointId } = job.data;

  const [timelines, deliveries, events] = await Promise.all([
    EventTimeline.deleteMany({ endpointId }).exec(),
    Delivery.deleteMany({ endpointId }).exec(),
    WebhookEvent.deleteMany({ endpointId }).exec(),
  ]);

  const counts = {
    timelines: timelines?.deletedCount ?? 0,
    deliveries: deliveries?.deletedCount ?? 0,
    events: events?.deletedCount ?? 0,
  };

  logger.info({ endpointId, counts }, 'Cleaned up deleted endpoint data');
  return counts;
}
