const SLUG_CACHE_PREFIX = 'endpoint:slug:';
const DEFAULT_TTL_SECONDS = 300;

export function createEndpointCache({ redis, logger, ttlSeconds = DEFAULT_TTL_SECONDS }) {
  const getBySlug = async (slug) => {
    if (!redis || !slug) {
      return null;
    }
    try {
      const cached = await redis.get(`${SLUG_CACHE_PREFIX}${slug}`);
      return cached ? JSON.parse(cached) : null;
    } catch (err) {
      // Fail-soft: fall back to MongoDB on cache read errors
      logger?.warn({ err, slug }, 'Failed to read endpoint slug cache');
      return null;
    }
  };

  const setBySlug = async (slug, endpointDoc) => {
    if (!redis || !slug || !endpointDoc) {
      return;
    }
    try {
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
            }
          : { enabled: false },
        validationRules: endpointDoc.validationRules ?? [],
      };
      await redis.set(
        `${SLUG_CACHE_PREFIX}${slug}`,
        JSON.stringify(payload),
        'EX',
        ttlSeconds
      );
    } catch (err) {
      // Fail-soft: never block requests if cache write fails
      logger?.warn({ err, slug }, 'Failed to write endpoint slug cache');
    }
  };

  const invalidateBySlug = async (slug) => {
    if (!redis || !slug) {
      return;
    }
    try {
      await redis.del(`${SLUG_CACHE_PREFIX}${slug}`);
    } catch (err) {
      // Fail-soft: Redis cache miss falls back directly to MongoDB
      logger?.warn({ err, slug }, 'Failed to invalidate endpoint slug cache');
    }
  };

  return { getBySlug, setBySlug, invalidateBySlug };
}
