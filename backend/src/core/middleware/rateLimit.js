import { TooManyRequestsError } from '../errors/index.js';

/**
 * Fixed-window rate limiter backed by the cache adapter (memory or Redis, plan §8.2), so limits
 * hold across API instances when Redis is used.
 *
 * @param {object} options
 * @param {{ incr: (key: string, ttlSeconds: number) => Promise<number> }} options.cache
 * @param {string} options.name Limiter name, part of the key.
 * @param {number} options.max Requests allowed per window.
 * @param {number} [options.windowSeconds]
 * @param {(req: import('express').Request) => string | null | undefined} [options.key]
 *   Identity to count; defaults to the client IP. Return null to skip limiting.
 */
export function rateLimit({ cache, name, max, windowSeconds = 60, key = (req) => req.ip }) {
  return async function rateLimitMiddleware(req, res, next) {
    const id = key(req);
    if (id === null || id === undefined || id === '') return next();
    const window = Math.floor(Date.now() / 1000 / windowSeconds);
    const count = await cache.incr(`rl:${name}:${id}:${window}`, windowSeconds);
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - count)));
    if (count > max) {
      const resetIn = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);
      res.setHeader('Retry-After', String(resetIn));
      return next(new TooManyRequestsError());
    }
    return next();
  };
}

/**
 * Checks a limit inside a service (for example per email address), throwing 429 when exceeded.
 * @returns {Promise<void>}
 */
export async function consumeLimit(cache, { name, id, max, windowSeconds = 60 }) {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const count = await cache.incr(`rl:${name}:${id}:${window}`, windowSeconds);
  if (count > max) throw new TooManyRequestsError();
}
