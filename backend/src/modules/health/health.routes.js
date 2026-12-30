import { Router } from 'express';
import { pingMongo } from '../../config/mongo.js';
import { pingRedis } from '../../config/redis.js';

export const healthRouter = Router();

// ================= LIVENESS =================
healthRouter.get('/live', (_req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

// ================= READINESS =================
healthRouter.get('/ready', async (_req, res) => {
  const [mongodb, redis] = await Promise.all([pingMongo(), pingRedis()]);
  const isReady = mongodb.status === 'up' && redis.status === 'up';

  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      status: isReady ? 'ready' : 'degraded',
      checks: { mongodb, redis },
      timestamp: new Date().toISOString(),
    },
  });
});
