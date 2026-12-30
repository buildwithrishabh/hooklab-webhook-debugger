import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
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

export const eventDeliveriesRouter = Router();
eventDeliveriesRouter.use(authenticate);
eventDeliveriesRouter.post('/:eventId/replays', validate(replayEventSchema), replayEvent);
eventDeliveriesRouter.get(
  '/:eventId/deliveries',
  validate(eventDeliveriesParamsSchema),
  listEventDeliveries
);

export const endpointDeliveriesRouter = Router();
endpointDeliveriesRouter.use(authenticate);
endpointDeliveriesRouter.post(
  '/:endpointId/replays/failed',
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
