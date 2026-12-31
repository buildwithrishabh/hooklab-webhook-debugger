import { Router } from 'express';
import { getEnv } from '../../config/env.js';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { registerSchema, loginSchema } from './auth.validators.js';
import { register, login, refresh, logout, getMe } from './auth.controller.js';

const env = getEnv();
const authRateLimit = createRateLimiter({
  prefix: 'auth',
  windowSeconds: 60,
  maxRequests: env.RATE_LIMIT_AUTH_MAX ?? 10,
  keyGenerator: (req) => req.ip || 'unknown',
  message: 'Too many authentication attempts, please try again shortly',
});

export const authRouter = Router();

authRouter.post('/register', authRateLimit, validate(registerSchema), register);
authRouter.post('/login', authRateLimit, validate(loginSchema), login);
authRouter.post('/refresh', authRateLimit, refresh);
authRouter.post('/logout', logout);
authRouter.get('/me', authenticate, getMe);
