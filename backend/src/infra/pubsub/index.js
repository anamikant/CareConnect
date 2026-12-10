import { EventEmitter } from 'node:events';

/**
 * Pub/sub adapter (plan A4, A14): `publish(channel, message)` and
 * `subscribe(channel, handler) → unsubscribe`. Messages are JSON. The `memory` driver works inside
 * one process; the `redis` driver fans messages out to every API instance (SSE hubs).
 * Handler errors are logged and never reach the publisher.
 */

const PREFIX = 'cc:';

export function createMemoryPubSub({ logger } = {}) {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);

  return {
    driver: 'memory',
    async publish(channel, message) {
      const raw = JSON.stringify(message);
      // Deliver asynchronously, like a network hop.
      queueMicrotask(() => emitter.emit(PREFIX + channel, raw));
    },
    async subscribe(channel, handler) {
      const listener = (raw) => {
        try {
          const result = handler(JSON.parse(raw));
          if (result?.catch) result.catch((err) => logger?.error({ err }, 'subscriber failed'));
        } catch (err) {
          logger?.error({ err }, 'subscriber failed');
        }
      };
      emitter.on(PREFIX + channel, listener);
      return async () => {
        emitter.off(PREFIX + channel, listener);
      };
    },
    listenerCount: (channel) => emitter.listenerCount(PREFIX + channel),
    async close() {
      emitter.removeAllListeners();
    },
  };
}

export async function createRedisPubSub({ redisUrl, logger }) {
  const { Redis } = await import('ioredis');
  const pub = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
  const sub = new Redis(redisUrl);
  const handlers = new Map();

  sub.on('message', (channel, raw) => {
    const set = handlers.get(channel);
    if (!set) return;
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    for (const handler of set) {
      Promise.resolve()
        .then(() => handler(message))
        .catch((err) => logger?.error({ err }, 'subscriber failed'));
    }
  });

  return {
    driver: 'redis',
    async publish(channel, message) {
      await pub.publish(PREFIX + channel, JSON.stringify(message));
    },
    async subscribe(channel, handler) {
      const full = PREFIX + channel;
      if (!handlers.has(full)) {
        handlers.set(full, new Set());
        await sub.subscribe(full);
      }
      handlers.get(full).add(handler);
      return async () => {
        const set = handlers.get(full);
        if (!set) return;
        set.delete(handler);
        if (!set.size) {
          handlers.delete(full);
          await sub.unsubscribe(full);
        }
      };
    },
    listenerCount: (channel) => handlers.get(PREFIX + channel)?.size ?? 0,
    async close() {
      handlers.clear();
      await Promise.allSettled([pub.quit(), sub.quit()]);
    },
  };
}

/** @param {object} config `env.cache` (pub/sub shares the cache driver and Redis URL). */
export async function createPubSub(config, { logger } = {}) {
  if (config.driver === 'redis') return createRedisPubSub({ redisUrl: config.redisUrl, logger });
  return createMemoryPubSub({ logger });
}
