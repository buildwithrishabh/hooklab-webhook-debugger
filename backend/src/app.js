import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { healthRouter } from './modules/health/health.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { endpointRouter } from './modules/endpoints/endpoint.routes.js';
import { ingestionRouter } from './modules/ingestion/ingestion.routes.js';
import {
  endpointEventsRouter,
  eventsRouter,
} from './modules/events/event.routes.js';
import {
  deliveriesRouter,
  endpointDeliveriesRouter,
  eventDeliveriesRouter,
} from './modules/deliveries/delivery.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

const env = getEnv();

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(requestIdMiddleware);

app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    autoLogging: {
      ignore: (req) => req.url === '/health/live',
    },
  })
);

app.use(helmet());

const allowedOrigins = new Set(env.CORS_ORIGIN);
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser requests (curl, server-to-server, tests)
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-Id',
      'Idempotency-Key',
    ],
  })
);

// Public webhook ingestion uses its own raw-body capture parser
app.use('/hooks', ingestionRouter);

// Standard API JSON limit
app.use('/api', express.json({ limit: env.STANDARD_BODY_LIMIT }));
app.use(cookieParser());

app.use('/health', healthRouter);

app.get('/api/v1', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      name: 'HookLab API',
      version: 'v1',
      status: 'ready',
    },
  });
});

const apiRateLimit = createRateLimiter({
  prefix: 'api',
  windowSeconds: 60,
  maxRequests: env.RATE_LIMIT_API_MAX ?? 120,
  keyGenerator: (req) => req.user?.id || req.ip || 'unknown',
  message: 'API rate limit exceeded, please try again shortly',
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/endpoints', apiRateLimit, endpointRouter, endpointEventsRouter, endpointDeliveriesRouter);
app.use('/api/v1/events', apiRateLimit, eventsRouter, eventDeliveriesRouter);
app.use('/api/v1/deliveries', apiRateLimit, deliveriesRouter);
app.use('/api/v1/admin', apiRateLimit, adminRouter);

app.use(notFoundHandler);
app.use(errorHandler);
