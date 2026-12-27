import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { registerSchema, loginSchema } from './auth.validators.js';
import { createAuthController } from './auth.controller.js';

export function createAuthRouter({ env, authenticate }) {
  const router = Router();
  const controller = createAuthController({ env });

  router.post('/register', validate(registerSchema), controller.register);
  router.post('/login', validate(loginSchema), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.getMe);

  return router;
}
