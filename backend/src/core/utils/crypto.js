import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

/** Crypto helpers for OTPs, opaque tokens and signed values (plan §8.1). */

/** Numeric one-time code from a CSPRNG, zero-padded (e.g. `'004219'`). */
export function generateOtp(digits = 6) {
  if (!Number.isInteger(digits) || digits < 4 || digits > 10)
    throw new RangeError('Invalid digits');
  return String(randomInt(0, 10 ** digits)).padStart(digits, '0');
}

/** Opaque random token, base64url (32 bytes = 256 bits by default). */
export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

export const uuid = () => randomUUID();

/** Hex SHA-256 (64 chars), used to store refresh tokens without the token itself. */
export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

/** Hex HMAC-SHA256 (64 chars), used for peppered OTP hashes and signed URLs. */
export function hmacSha256(secret, value) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

/** Constant-time string comparison; false for different lengths or non-strings. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
