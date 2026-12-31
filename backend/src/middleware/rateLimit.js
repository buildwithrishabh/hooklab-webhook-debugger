import { getRedisClient } from '../config/redis.js';
import { logger } from '../config/logger.js';

/**
 * Redis-backed fixed-window rate limiter middleware.
 * Fails soft if Redis is unavailable so cache/limiter outages do not take down the API.
 */
export function createRateLimiter({
  prefix,
  windowSeconds = 60,
  maxRequests,
  keyGenerator = (req) => req.ip || 'unknown',
  getClient = () => getRedisClient(),
  message = 'Too many requests, please try again later',
}) {
  return async function rateLimitMiddleware(req, res, next) {
    try {
      const redis = getClient();
      if (!redis || (redis.status && redis.status !== 'ready')) {
        return next();
      }

      const identifier = keyGenerator(req);
      const key = `ratelimit:${prefix}:${identifier}`;
      const count = await redis.incr(key);

      let ttl = windowSeconds;
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      } else {
        const currentTtl = await redis.ttl(key);
        if (currentTtl === -1) {
          await redis.expire(key, windowSeconds);
        } else if (currentTtl > 0) {
          ttl = currentTtl;
        }
      }

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

      if (count > maxRequests) {
        res.setHeader('Retry-After', String(ttl));
        return res.status(429).json({
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message,
          },
          requestId: req.id ?? null,
        });
      }

      return next();
    } catch (err) {
      logger.warn({ err, prefix }, 'Rate limiter failed soft due to Redis error');
      return next();
    }
  };
}
