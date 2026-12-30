import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  createEndpointSchema,
  updateEndpointSchema,
  toggleEndpointSchema,
  endpointIdParamsSchema,
} from './endpoint.validators.js';
import {
  createEndpoint,
  listEndpoints,
  getEndpoint,
  updateEndpoint,
  toggleEndpoint,
  rotateSecret,
  deleteEndpoint,
} from './endpoint.controller.js';

export const endpointRouter = Router();

endpointRouter.use(authenticate);

endpointRouter.post('/', validate(createEndpointSchema), createEndpoint);
endpointRouter.get('/', listEndpoints);
endpointRouter.get('/:endpointId', validate(endpointIdParamsSchema), getEndpoint);
endpointRouter.patch('/:endpointId', validate(updateEndpointSchema), updateEndpoint);
endpointRouter.post('/:endpointId/toggle', validate(toggleEndpointSchema), toggleEndpoint);
endpointRouter.post('/:endpointId/rotate-secret', validate(endpointIdParamsSchema), rotateSecret);
endpointRouter.delete('/:endpointId', validate(endpointIdParamsSchema), deleteEndpoint);
