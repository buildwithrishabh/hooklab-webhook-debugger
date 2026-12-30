import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  compareEventsSchema,
  eventIdParamsSchema,
  listEventsSchema,
} from './event.validators.js';
import {
  compareEndpointEvents,
  listEvents,
  getEvent,
  getEventTimeline,
} from './event.controller.js';

export const endpointEventsRouter = Router();
endpointEventsRouter.use(authenticate);
endpointEventsRouter.get(
  '/:endpointId/events/compare',
  validate(compareEventsSchema),
  compareEndpointEvents
);
endpointEventsRouter.get('/:endpointId/events', validate(listEventsSchema), listEvents);

export const eventsRouter = Router();
eventsRouter.use(authenticate);
eventsRouter.get('/:eventId', validate(eventIdParamsSchema), getEvent);
eventsRouter.get('/:eventId/timeline', validate(eventIdParamsSchema), getEventTimeline);
