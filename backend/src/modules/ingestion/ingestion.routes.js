import { Router } from 'express';
import { createRawBodyCapture } from '../../middleware/rawBody.js';
import { createIngestionController } from './ingestion.controller.js';

export function createIngestionRouter({ env, endpointCache, realtime }) {
  const router = Router();
  const rawBodyCapture = createRawBodyCapture(env.MAX_WEBHOOK_BODY_BYTES);
  const controller = createIngestionController({ endpointCache, realtime });

  router.all('/:slug', rawBodyCapture, controller.ingest);

  return router;
}
