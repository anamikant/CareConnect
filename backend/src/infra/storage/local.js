import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hmacSha256, safeEqual } from '../../core/utils/crypto.js';
import { assertKey } from './keys.js';

/**
 * Local-disk storage for development (plan A9). Files are read through
 * `GET /api/v1/files/signed/:token`, where the token is `base64url(payload).hmac` and the payload
 * holds the key and an expiry. A changed byte or a passed expiry makes the token invalid.
 */

function sign(secret, payload) {
  return hmacSha256(secret, `cc-file:${payload}`);
}

/** @returns {string} token */
export function createFileToken(secret, key, expiresAtSeconds) {
  const payload = Buffer.from(JSON.stringify({ k: key, e: expiresAtSeconds })).toString(
    'base64url',
  );
  return `${payload}.${sign(secret, payload)}`;
}

/**
 * @returns {string | null} The key when the token is authentic and unexpired, otherwise null.
 */
export function verifyFileToken(secret, token, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  if (!safeEqual(signature, sign(secret, payload))) return null;
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!Number.isInteger(parsed?.e) || parsed.e <= nowSeconds) return null;
  try {
    return assertKey(parsed.k);
  } catch {
    return null;
  }
}

/**
 * @param {object} config
 * @param {string} config.localDir Root directory.
 * @param {string} config.fileUrlSecret HMAC secret.
 * @param {string} [config.urlPrefix] Path the signed-file route is mounted on.
 */
export function createLocalStorage({
  localDir,
  fileUrlSecret,
  urlPrefix = '/api/v1/files/signed',
}) {
  const root = path.resolve(localDir);
  const fullPath = (key) => {
    const resolved = path.resolve(root, assertKey(key));
    if (!resolved.startsWith(root + path.sep)) throw new TypeError('Invalid storage key');
    return resolved;
  };

  return {
    driver: 'local',
    async put(key, buffer) {
      const file = fullPath(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, buffer);
      return { key };
    },
    async get(key) {
      try {
        return await readFile(fullPath(key));
      } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
      }
    },
    async getSignedUrl(key, ttlSeconds = 300) {
      assertKey(key);
      const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
      return `${urlPrefix}/${createFileToken(fileUrlSecret, key, expires)}`;
    },
    async delete(key) {
      await rm(fullPath(key), { force: true });
    },
    /** Used by the signed-file route. */
    resolveToken: (token) => verifyFileToken(fileUrlSecret, token),
    async close() {},
  };
}
