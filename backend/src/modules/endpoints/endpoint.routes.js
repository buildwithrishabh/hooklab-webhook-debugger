import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import {
  createEndpointSchema,
  updateEndpointSchema,
  toggleEndpointSchema,
  endpointIdParamsSchema,
} from './endpoint.validators.js';
import { createEndpointController } from './endpoint.controller.js';

export function createEndpointRouter({ env, endpointCache, authenticate, queues }) {
  const router = Router();
  const controller = createEndpointController({
    env,
    endpointCache,
    queues,
  });

  router.use(authenticate);

  router.post('/', validate(createEndpointSchema), controller.createEndpoint);
  router.get('/', controller.listEndpoints);
  router.get(
    '/:endpointId',
    validate(endpointIdParamsSchema),
    controller.getEndpoint
  );
  router.patch(
    '/:endpointId',
    validate(updateEndpointSchema),
    controller.updateEndpoint
  );
  router.post(
    '/:endpointId/toggle',
    validate(toggleEndpointSchema),
    controller.toggleEndpoint
  );
  router.post(
    '/:endpointId/rotate-secret',
    validate(endpointIdParamsSchema),
    controller.rotateSecret
  );
  router.delete(
    '/:endpointId',
    validate(endpointIdParamsSchema),
    controller.deleteEndpoint
  );

  return router;
}
