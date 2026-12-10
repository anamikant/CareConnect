import { createLocalStorage } from './local.js';
import { createS3Storage } from './s3.js';

export { buildKey, mimeForKey, MIME_BY_EXT } from './keys.js';

/**
 * Storage adapter (plan A4, A9): `put(key, buffer, mime)`, `get(key)`,
 * `getSignedUrl(key, ttlSeconds)` and `delete(key)`. The database stores keys only.
 * @param {object} config `env.storage` plus `region`.
 */
export async function createStorage(config) {
  if (config.driver === 's3') return createS3Storage(config);
  return createLocalStorage(config);
}
