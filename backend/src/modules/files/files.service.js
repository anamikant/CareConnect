import { SIGNED_URL_TTL_SECONDS } from '../../config/constants.js';
import { buildKey } from '../../infra/storage/index.js';

/**
 * File storage for modules (plan A9, §8.4): stores verified uploads under
 * `<prefix>/<userId>/<uuid>.<ext>` in private storage and hands out short-lived signed URLs.
 * The database only ever stores the returned key.
 */
export function createFilesService({ storage, logger }) {
  return {
    /** @param {{ buffer: Buffer, mime: string, ext: string }} upload From the upload middleware. */
    async store(prefix, userId, upload) {
      const key = buildKey(prefix, userId, upload.ext);
      await storage.put(key, upload.buffer, upload.mime);
      return key;
    },

    signedUrl(key, ttlSeconds = SIGNED_URL_TTL_SECONDS) {
      return key ? storage.getSignedUrl(key, ttlSeconds) : Promise.resolve(null);
    },

    read: (key) => storage.get(key),

    /** Deletes an object; failures are logged, never thrown (the key is already unlinked). */
    async remove(key) {
      if (!key) return;
      try {
        await storage.delete(key);
      } catch (err) {
        logger?.warn({ err }, 'could not delete stored file');
      }
    },
  };
}
