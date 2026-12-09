import { BadRequestError, ConflictError, ServiceUnavailableError } from '../errors/index.js';

/**
 * Maps MySQL driver errors to safe API errors (plan §8.2). Messages never include the SQL,
 * the key name or the offending value, because those can leak personal data.
 */

const BY_CODE = {
  ER_DUP_ENTRY: () => new ConflictError('This record already exists', { code: 'DUPLICATE' }),
  // A row still references the one being deleted or changed.
  ER_ROW_IS_REFERENCED_2: () =>
    new ConflictError('This record is still in use', { code: 'REFERENCED' }),
  ER_ROW_IS_REFERENCED: () =>
    new ConflictError('This record is still in use', { code: 'REFERENCED' }),
  // The row being written points at a parent that does not exist.
  ER_NO_REFERENCED_ROW_2: () =>
    new BadRequestError('A referenced record does not exist', { code: 'INVALID_REFERENCE' }),
  ER_NO_REFERENCED_ROW: () =>
    new BadRequestError('A referenced record does not exist', { code: 'INVALID_REFERENCE' }),
  ER_CHECK_CONSTRAINT_VIOLATED: () =>
    new BadRequestError('A value is outside the allowed range', { code: 'CONSTRAINT_VIOLATION' }),
  ER_LOCK_DEADLOCK: () =>
    new ConflictError('The record was changed at the same time, please retry', {
      code: 'CONCURRENT_UPDATE',
    }),
  ER_LOCK_WAIT_TIMEOUT: () =>
    new ConflictError('The record is busy, please retry', { code: 'CONCURRENT_UPDATE' }),
};

const UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'PROTOCOL_CONNECTION_LOST',
  'ER_CON_COUNT_ERROR',
]);

/** True for errors that came from the MySQL driver or the Knex pool. */
export function isDbError(err) {
  return Boolean(err && (typeof err.sqlState === 'string' || err.name === 'KnexTimeoutError'));
}

/**
 * @param {unknown} err
 * @returns {import('../errors/AppError.js').AppError | null} The mapped error, or null when the
 *   error is not a recognised database error.
 */
export function mapMysqlError(err) {
  if (!err || typeof err !== 'object') return null;
  const make = BY_CODE[err.code];
  if (make) {
    const mapped = make();
    mapped.cause = err;
    return mapped;
  }
  if (UNAVAILABLE_CODES.has(err.code) || err.name === 'KnexTimeoutError') {
    return new ServiceUnavailableError('The database is unavailable', { cause: err });
  }
  return null;
}
