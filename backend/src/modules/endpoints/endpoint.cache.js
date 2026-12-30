import { getRedisClient } from '../../config/redis.js';
import { logger } from '../../config/logger.js';

const SLUG_CACHE_PREFIX = 'endpoint:slug:';
const DEFAULT_TTL_SECONDS = 300;

export const endpointCache = {
  async getBySlug(slug) {
    if (!slug) {
      return null;
    }
    try {
      const redis = getRedisClient();
      const cached = await redis.get(`${SLUG_CACHE_PREFIX}${slug}`);
      return cached ? JSON.parse(cached) : null;
    } catch (err) {
      // Fail-soft: fall back to MongoDB on cache read errors
      logger.warn({ err, slug }, 'Failed to read endpoint slug cache');
      return null;
    }
  },

  async setBySlug(slug, endpointDoc) {
    if (!slug || !endpointDoc) {
      return;
    }
    try {
      const redis = getRedisClient();
      const payload = {
        _id: String(endpointDoc._id ?? endpointDoc.id),
        ownerId: String(endpointDoc.ownerId),
        slug: endpointDoc.slug,
        isEnabled: Boolean(endpointDoc.isEnabled),
        retentionDays: endpointDoc.retentionDays ?? 30,
        signatureConfig: endpointDoc.signatureConfig
          ? {
              enabled: Boolean(endpointDoc.signatureConfig.enabled),
              headerName: endpointDoc.signatureConfig.headerName,
              algorithm: endpointDoc.signatureConfig.algorithm,
              secretEncrypted: endpointDoc.signatureConfig.secretEncrypted ?? null,
            }
          : { enabled: false },
        validationRules: endpointDoc.validationRules ?? [],
      };
      await redis.set(
        `${SLUG_CACHE_PREFIX}${slug}`,
        JSON.stringify(payload),
        'EX',
        DEFAULT_TTL_SECONDS
      );
    } catch (err) {
      // Fail-soft: never block requests if cache write fails
      logger.warn({ err, slug }, 'Failed to write endpoint slug cache');
    }
  },

  async invalidateBySlug(slug) {
    if (!slug) {
      return;
    }
    try {
      const redis = getRedisClient();
      await redis.del(`${SLUG_CACHE_PREFIX}${slug}`);
    } catch (err) {
      // Fail-soft: Redis cache miss falls back directly to MongoDB
      logger.warn({ err, slug }, 'Failed to invalidate endpoint slug cache');
    }
  },
};
