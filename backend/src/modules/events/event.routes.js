import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { eventIdParamsSchema, listEventsSchema } from './event.validators.js';
import { createEventController } from './event.controller.js';

export function createEndpointEventsRouter({ authenticate }) {
  const router = Router();
  const controller = createEventController();

  router.use(authenticate);

  router.get(
    '/:endpointId/events',
    validate(listEventsSchema),
    controller.listEvents
  );

  return router;
}

export function createEventsRouter({ authenticate }) {
  const router = Router();
  const controller = createEventController();

  router.use(authenticate);

  router.get('/:eventId', validate(eventIdParamsSchema), controller.getEvent);
  router.get(
    '/:eventId/timeline',
    validate(eventIdParamsSchema),
    controller.getEventTimeline
  );

  return router;
}
