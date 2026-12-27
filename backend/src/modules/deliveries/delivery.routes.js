import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import {
  deliveryIdParamsSchema,
  eventDeliveriesParamsSchema,
  listEndpointDeliveriesSchema,
  replayEventSchema,
} from './delivery.validators.js';
import { createDeliveryController } from './delivery.controller.js';

export function createEventDeliveriesRouter({ env, queues, authenticate, ssrfCheck }) {
  const router = Router();
  const controller = createDeliveryController({ env, queues, ssrfCheck });

  router.use(authenticate);

  router.post('/:eventId/replays', validate(replayEventSchema), controller.replayEvent);
  router.get(
    '/:eventId/deliveries',
    validate(eventDeliveriesParamsSchema),
    controller.listEventDeliveries
  );

  return router;
}

export function createEndpointDeliveriesRouter({ env, queues, authenticate, ssrfCheck }) {
  const router = Router();
  const controller = createDeliveryController({ env, queues, ssrfCheck });

  router.use(authenticate);

  router.get(
    '/:endpointId/deliveries',
    validate(listEndpointDeliveriesSchema),
    controller.listEndpointDeliveries
  );

  return router;
}

export function createDeliveriesRouter({ env, queues, authenticate, ssrfCheck }) {
  const router = Router();
  const controller = createDeliveryController({ env, queues, ssrfCheck });

  router.use(authenticate);

  router.get('/:deliveryId', validate(deliveryIdParamsSchema), controller.getDelivery);

  return router;
}
