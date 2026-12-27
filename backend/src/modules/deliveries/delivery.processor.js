import { performance } from 'node:perf_hooks';
import { UnrecoverableError } from 'bullmq';
import { validateReplayUrl } from '../../lib/ssrfGuard.js';
import { WebhookEvent } from '../events/webhookEvent.model.js';
import { EventTimeline } from '../events/eventTimeline.model.js';
import { Delivery } from './delivery.model.js';

const MAX_RESPONSE_SNIPPET_BYTES = 4096;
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

function truncateSnippet(text) {
  if (!text) return null;
  const buf = Buffer.from(text, 'utf8');
  if (buf.length <= MAX_RESPONSE_SNIPPET_BYTES) return text;
  return buf.subarray(0, MAX_RESPONSE_SNIPPET_BYTES).toString('utf8');
}

function isRetryableStatus(status) {
  return status >= 500 || status === 408 || status === 429;
}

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
export async function processDeliveryJob(job, deps) {
  const {
    env,
    logger,
    fetchImpl = fetch,
    emitDeliveryUpdated,
    DeliveryModel = Delivery,
    WebhookEventModel = WebhookEvent,
    EventTimelineModel = EventTimeline,
    ssrfCheck = validateReplayUrl,
  } = deps;

  const { deliveryId, eventId, endpointId, targetUrl } = job.data;

  const delivery = await DeliveryModel.findById(deliveryId).exec();
  if (!delivery || delivery.status === 'succeeded') {
    return { skipped: true };
  }

  const event = await WebhookEventModel.findById(eventId).exec();
  if (!event) {
    const now = new Date();
    const failed = await DeliveryModel.findByIdAndUpdate(
      deliveryId,
      { $set: { status: 'failed', completedAt: now } },
      { new: true }
    ).exec();
    if (failed) {
      emitDeliveryUpdated?.(String(endpointId), serializeDeliverySummary(failed));
    }
    throw new UnrecoverableError('Source webhook event no longer exists');
  }

  await DeliveryModel.findByIdAndUpdate(deliveryId, {
    $set: { status: 'in_progress' },
  }).exec();

  const attemptNumber = (delivery.attemptCount ?? 0) + 1;
  const maxAttempts = job.opts?.attempts ?? delivery.maxAttempts ?? 3;
  const isFinalAttempt = attemptNumber >= maxAttempts;

  // Re-validate URL at execution time to defend against DNS rebinding
  try {
    await ssrfCheck(targetUrl, {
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

    const updated = await DeliveryModel.findByIdAndUpdate(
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

    await EventTimelineModel.create({
      eventId,
      endpointId,
      type: 'delivery_failed',
      message: `Replay blocked: ${err.message}`,
      metadata: { deliveryId, attemptNumber, reason: 'SSRF_BLOCKED' },
      occurredAt: now,
      expiresAt: delivery.expiresAt,
    });

    if (updated) {
      emitDeliveryUpdated?.(String(endpointId), serializeDeliverySummary(updated));
    }
    throw new UnrecoverableError(err.message);
  }

  // Execute outbound HTTP request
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
    const response = await fetchImpl(targetUrl, {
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

    if (responseStatus >= 200 && responseStatus < 300) {
      const durationMs = Math.round(performance.now() - start);
      const now = new Date();
      const updated = await DeliveryModel.findByIdAndUpdate(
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

      await EventTimelineModel.create({
        eventId,
        endpointId,
        type: 'delivery_succeeded',
        message: `Replay succeeded with HTTP ${responseStatus} (${durationMs}ms)`,
        metadata: { deliveryId, statusCode: responseStatus, durationMs, attemptNumber },
        occurredAt: now,
        expiresAt: delivery.expiresAt,
      });

      if (updated) {
        emitDeliveryUpdated?.(String(endpointId), serializeDeliverySummary(updated));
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

  const durationMs = Math.round(performance.now() - start);
  const now = new Date();
  const nonRetryable = responseStatus !== null && !isRetryableStatus(responseStatus);
  const markFailed = nonRetryable || isFinalAttempt;

  const updated = await DeliveryModel.findByIdAndUpdate(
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

  await EventTimelineModel.create({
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
    emitDeliveryUpdated?.(String(endpointId), serializeDeliverySummary(updated));
  }

  logger?.warn(
    { deliveryId, endpointId, attemptNumber, responseStatus, errorMessage },
    'Replay delivery attempt failed'
  );

  if (nonRetryable) {
    throw new UnrecoverableError(errorMessage);
  }

  throw new Error(errorMessage);
}

// ================= CLEANUP JOB PROCESSOR =================
export async function processCleanupJob(job, deps) {
  const {
    logger,
    DeliveryModel = Delivery,
    WebhookEventModel = WebhookEvent,
    EventTimelineModel = EventTimeline,
  } = deps;

  const { endpointId } = job.data;

  const [timelines, deliveries, events] = await Promise.all([
    EventTimelineModel.deleteMany({ endpointId }).exec(),
    DeliveryModel.deleteMany({ endpointId }).exec(),
    WebhookEventModel.deleteMany({ endpointId }).exec(),
  ]);

  const counts = {
    timelines: timelines?.deletedCount ?? 0,
    deliveries: deliveries?.deletedCount ?? 0,
    events: events?.deletedCount ?? 0,
  };

  logger?.info({ endpointId, counts }, 'Cleaned up deleted endpoint data');
  return counts;
}
