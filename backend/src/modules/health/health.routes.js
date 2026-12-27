import { Router } from 'express';

export function createHealthRouter({ checkMongo, checkRedis }) {
  const router = Router();

  // ================= LIVENESS =================
  router.get('/live', (_req, res) => {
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
  router.get('/ready', async (_req, res) => {
    const [mongodb, redis] = await Promise.all([checkMongo(), checkRedis()]);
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

  return router;
}
