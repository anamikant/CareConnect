import { uuid } from '../../core/utils/crypto.js';

/**
 * Object keys look like `verification/{userId}/{uuid}.{ext}` (plan §8.4). Only keys made of safe
 * path segments are accepted, so a key can never escape the storage root.
 */
const KEY_PATTERN = /^[a-z0-9-]+(\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}){1,4}$/;

export const MIME_BY_EXT = Object.freeze({
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
});

export function assertKey(key) {
  if (typeof key !== 'string' || key.length > 255 || !KEY_PATTERN.test(key) || key.includes('..')) {
    throw new TypeError('Invalid storage key');
  }
  return key;
}

/** Builds a fresh key, e.g. `buildKey('profile-photos', 42, 'jpg')`. */
export function buildKey(prefix, ownerId, ext) {
  if (!MIME_BY_EXT[ext]) throw new TypeError(`Unsupported file extension "${ext}"`);
  return assertKey(`${prefix}/${ownerId}/${uuid()}.${ext}`);
}

export function mimeForKey(key) {
  const ext = key.split('.').pop();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}
