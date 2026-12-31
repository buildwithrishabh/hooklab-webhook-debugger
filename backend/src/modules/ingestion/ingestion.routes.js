import { Router } from 'express';
import { getEnv } from '../../config/env.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { rawBodyCapture } from '../../middleware/rawBody.js';
import { ingest } from './ingestion.controller.js';

const env = getEnv();
const ingestRateLimit = createRateLimiter({
  prefix: 'ingest',
  windowSeconds: 60,
  maxRequests: env.RATE_LIMIT_INGEST_MAX ?? 120,
  keyGenerator: (req) => `${req.params.slug || 'unknown'}:${req.ip || 'unknown'}`,
  message: 'Webhook ingestion rate limit exceeded',
});

export const ingestionRouter = Router();

ingestionRouter.all('/:slug', ingestRateLimit, rawBodyCapture, ingest);
