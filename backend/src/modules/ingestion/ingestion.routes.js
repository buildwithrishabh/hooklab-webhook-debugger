import { Router } from 'express';
import { rawBodyCapture } from '../../middleware/rawBody.js';
import { ingest } from './ingestion.controller.js';

export const ingestionRouter = Router();

ingestionRouter.all('/:slug', rawBodyCapture, ingest);
