import { Router } from 'express';
import { getEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import {
  deliveryIdParamsSchema,
  eventDeliveriesParamsSchema,
  listEndpointDeliveriesSchema,
  replayEventSchema,
  replayFailedSchema,
} from './delivery.validators.js';
import {
  replayEvent,
  replayFailedDeliveries,
  listEventDeliveries,
  listEndpointDeliveries,
  getDelivery,
} from './delivery.controller.js';

const env = getEnv();
const replayRateLimit = createRateLimiter({
  prefix: 'replay',
  windowSeconds: 60,
  maxRequests: env.RATE_LIMIT_REPLAY_MAX ?? 30,
  keyGenerator: (req) => req.user?.id || req.ip || 'unknown',
  message: 'Too many replay requests, please slow down',
});

export const eventDeliveriesRouter = Router();
eventDeliveriesRouter.use(authenticate);
eventDeliveriesRouter.post('/:eventId/replays', replayRateLimit, validate(replayEventSchema), replayEvent);
eventDeliveriesRouter.get(
  '/:eventId/deliveries',
  validate(eventDeliveriesParamsSchema),
  listEventDeliveries
);

export const endpointDeliveriesRouter = Router();
endpointDeliveriesRouter.use(authenticate);
endpointDeliveriesRouter.post(
  '/:endpointId/replays/failed',
  replayRateLimit,
  validate(replayFailedSchema),
  replayFailedDeliveries
);
endpointDeliveriesRouter.get(
  '/:endpointId/deliveries',
  validate(listEndpointDeliveriesSchema),
  listEndpointDeliveries
);

export const deliveriesRouter = Router();
deliveriesRouter.use(authenticate);
deliveriesRouter.get('/:deliveryId', validate(deliveryIdParamsSchema), getDelivery);
