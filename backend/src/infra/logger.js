import pino from 'pino';

/**
 * Structured logger (pino). Personal data and secrets are redacted wherever they appear in a
 * logged object, up to two levels deep (plan §8.2, fixes D11).
 */

const SENSITIVE_KEYS = [
  'password',
  'newPassword',
  'passwordHash',
  'password_hash',
  'code',
  'otp',
  'token',
  'accessToken',
  'refreshToken',
  'registrationToken',
  'cookie',
  'authorization',
  'email',
  'phone',
  'secret',
];

export const REDACT_PATHS = [
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
  ...SENSITIVE_KEYS.map((key) => `*.*.${key}`),
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
];

/**
 * @param {object} [options]
 * @param {string} [options.level]
 * @param {boolean} [options.pretty] Human-readable output for local development.
 * @param {import('pino').DestinationStream} [options.destination] Custom stream (tests).
 */
export function createLogger({ level = 'info', pretty = false, destination } = {}) {
  const options = {
    level,
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
  };
  if (destination) return pino(options, destination);
  if (pretty) {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss' },
      },
    });
  }
  return pino(options);
}
