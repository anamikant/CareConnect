import { createCache, createMemoryCache } from './cache/index.js';
import { createFaceMatcher, createNoFaceMatcher } from './face/index.js';
import { createGeocoder, createNoGeocoder } from './geocoding/index.js';
import { createConsoleMailer, createMailer } from './mail/index.js';
import { createMemoryPubSub, createPubSub } from './pubsub/index.js';
import { createStorage } from './storage/index.js';
import { createLocalStorage } from './storage/local.js';

/**
 * Builds every external-service adapter from the validated config (plan A4). The result is spread
 * into the app's dependencies: `{ mailer, storage, cache, pubsub, face, geocoder }`.
 */

function withClose(infra, logger) {
  return {
    ...infra,
    async close() {
      const results = await Promise.allSettled(
        Object.values(infra).map((adapter) => adapter?.close?.()),
      );
      for (const result of results) {
        if (result.status === 'rejected')
          logger?.warn({ err: result.reason }, 'adapter close failed');
      }
    },
  };
}

/** @param {ReturnType<typeof import('../config/env.js').loadEnv>} env */
export async function createInfra(env, { logger } = {}) {
  const region = env.aws.region;
  const [mailer, storage, cache, pubsub, face, geocoder] = await Promise.all([
    createMailer({ ...env.mail, region }, { logger, print: env.nodeEnv === 'development' }),
    createStorage({ ...env.storage, region }),
    createCache(env.cache),
    createPubSub(env.cache, { logger }),
    createFaceMatcher({ ...env.faceMatch, region }),
    createGeocoder(env.geocoding),
  ]);
  return withClose({ mailer, storage, cache, pubsub, face, geocoder }, logger);
}

/**
 * In-process adapters only (console mail, local storage, memory cache and pub/sub, no face match
 * or geocoding), built synchronously. Tests use it; pass overrides to swap any adapter.
 */
export function createLocalInfra(env, { logger, overrides = {} } = {}) {
  return withClose(
    {
      mailer: createConsoleMailer(env.mail, { logger }),
      storage: createLocalStorage(env.storage),
      cache: createMemoryCache(),
      pubsub: createMemoryPubSub({ logger }),
      face: createNoFaceMatcher(),
      geocoder: createNoGeocoder(),
      ...overrides,
    },
    logger,
  );
}
