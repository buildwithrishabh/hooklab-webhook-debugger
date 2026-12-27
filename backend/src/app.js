import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { requestIdMiddleware } from './middleware/requestId.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createEndpointRouter } from './modules/endpoints/endpoint.routes.js';
import { createIngestionRouter } from './modules/ingestion/ingestion.routes.js';
import {
  createEndpointEventsRouter,
  createEventsRouter,
} from './modules/events/event.routes.js';
import {
  createDeliveriesRouter,
  createEndpointDeliveriesRouter,
  createEventDeliveriesRouter,
} from './modules/deliveries/delivery.routes.js';

export function createApp({
  env,
  logger,
  checkMongo,
  checkRedis,
  endpointCache,
  realtime,
  queues,
  ssrfCheck,
}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);

  if (logger) {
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
  }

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
  if (endpointCache) {
    app.use(
      '/hooks',
      createIngestionRouter({
        env,
        endpointCache,
        realtime,
      })
    );
  }

  // Standard API JSON limit
  app.use('/api', express.json({ limit: env.STANDARD_BODY_LIMIT }));
  app.use(cookieParser());

  app.use('/health', createHealthRouter({ checkMongo, checkRedis }));

  app.get('/api/v1', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: 'HookLab API',
        version: 'v1',
        status: 'phase-3-ready',
      },
    });
  });

  if (endpointCache) {
    const { authenticate } = createAuthMiddleware({ env });

    app.use(
      '/api/v1/auth',
      createAuthRouter({
        env,
        authenticate,
      })
    );

    app.use(
      '/api/v1/endpoints',
      createEndpointRouter({
        env,
        endpointCache,
        authenticate,
        queues,
      }),
      createEndpointEventsRouter({
        authenticate,
      }),
      ...(queues
        ? [
            createEndpointDeliveriesRouter({
              env,
              queues,
              authenticate,
              ssrfCheck,
            }),
          ]
        : [])
    );

    app.use(
      '/api/v1/events',
      createEventsRouter({
        authenticate,
      }),
      ...(queues
        ? [
            createEventDeliveriesRouter({
              env,
              queues,
              authenticate,
              ssrfCheck,
            }),
          ]
        : [])
    );

    if (queues) {
      app.use(
        '/api/v1/deliveries',
        createDeliveriesRouter({
          env,
          queues,
          authenticate,
          ssrfCheck,
        })
      );
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
