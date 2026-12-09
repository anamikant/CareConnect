import { LRUCache } from 'lru-cache';

/**
 * Cache adapter (plan A4): `get`, `set(key, value, ttlSeconds)`, `del`, and
 * `incr(key, ttlSeconds?)` (the TTL is set when the counter is created and never extended, which
 * gives fixed windows for rate limiting). Values are JSON-serialisable. Keys get a `cc:` prefix.
 */

const PREFIX = 'cc:';

export function createMemoryCache({ max = 10_000 } = {}) {
  const lru = new LRUCache({ max, ttlAutopurge: false });
  const ttlMs = (seconds) => (seconds ? seconds * 1000 : 0);

  return {
    driver: 'memory',
    async get(key) {
      const raw = lru.get(PREFIX + key);
      return raw === undefined ? null : JSON.parse(raw);
    },
    async set(key, value, ttlSeconds) {
      lru.set(PREFIX + key, JSON.stringify(value), { ttl: ttlMs(ttlSeconds) });
    },
    async del(key) {
      lru.delete(PREFIX + key);
    },
    async incr(key, ttlSeconds) {
      const full = PREFIX + key;
      const current = lru.get(full);
      if (current === undefined) {
        lru.set(full, '1', { ttl: ttlMs(ttlSeconds) });
        return 1;
      }
      const next = Number(JSON.parse(current)) + 1;
      const remaining = lru.getRemainingTTL(full);
      const ttl = Number.isFinite(remaining) && remaining > 0 ? remaining : 0;
      lru.set(full, String(next), { ttl });
      return next;
    },
    async ttl(key) {
      const remaining = lru.getRemainingTTL(PREFIX + key);
      if (!lru.has(PREFIX + key)) return -2;
      return Number.isFinite(remaining) && remaining > 0 ? Math.ceil(remaining / 1000) : -1;
    },
    async close() {
      lru.clear();
    },
  };
}

export async function createRedisCache({ redisUrl }) {
  const { Redis } = await import('ioredis');
  const redis = new Redis(redisUrl, { lazyConnect: false, maxRetriesPerRequest: 2 });

  return {
    driver: 'redis',
    redis,
    async get(key) {
      const raw = await redis.get(PREFIX + key);
      return raw === null ? null : JSON.parse(raw);
    },
    async set(key, value, ttlSeconds) {
      const raw = JSON.stringify(value);
      if (ttlSeconds) await redis.set(PREFIX + key, raw, 'EX', ttlSeconds);
      else await redis.set(PREFIX + key, raw);
    },
    async del(key) {
      await redis.del(PREFIX + key);
    },
    async incr(key, ttlSeconds) {
      const full = PREFIX + key;
      if (!ttlSeconds) return redis.incr(full);
      const results = await redis.multi().set(full, '0', 'EX', ttlSeconds, 'NX').incr(full).exec();
      return Number(results[1][1]);
    },
    async ttl(key) {
      return redis.ttl(PREFIX + key);
    },
    async close() {
      await redis.quit();
    },
  };
}

/** @param {object} config `env.cache` */
export async function createCache(config) {
  if (config.driver === 'redis') return createRedisCache(config);
  return createMemoryCache();
}
