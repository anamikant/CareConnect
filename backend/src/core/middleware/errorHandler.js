import { ZodError } from 'zod';
import {
  AppError,
  BadRequestError,
  PayloadTooLargeError,
  ValidationError,
} from '../errors/index.js';
import { isDbError, mapMysqlError } from '../utils/mysqlErrors.js';
import { formatIssues } from './validate.js';

/** Errors raised by express.json() (body-parser) carry a `type`. */
function fromBodyParser(err) {
  if (err.type === 'entity.too.large') return new PayloadTooLargeError();
  if (err.type === 'entity.parse.failed') {
    return new BadRequestError('The request body is not valid JSON', { code: 'INVALID_JSON' });
  }
  if (err.type === 'encoding.unsupported' || err.type === 'charset.unsupported') {
    return new BadRequestError('Unsupported body encoding', { code: 'UNSUPPORTED_ENCODING' });
  }
  return null;
}

function toAppError(err) {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) return new ValidationError(formatIssues('input', err.issues));
  return (err && typeof err === 'object' && (fromBodyParser(err) ?? mapMysqlError(err))) || null;
}

/**
 * Database errors carry the SQL and, in their message, the bound values (for example the email in
 * a duplicate-key error). Only their codes are logged, plus the server message outside production.
 */
function loggable(err, isProduction) {
  if (!isDbError(err)) return err;
  const safe = { type: err.name, code: err.code, errno: err.errno, sqlState: err.sqlState };
  if (!isProduction) safe.sqlMessage = err.sqlMessage;
  return safe;
}

/**
 * Final error handler: maps every error to `{ error: { code, message, details? } }`. Unknown
 * errors become a generic 500. Stack traces are logged with the request id and never sent to the
 * client (plan §8.2, fixes D6).
 * @param {import('pino').Logger} logger Fallback logger when the request has none.
 * @param {object} [options]
 * @param {boolean} [options.isProduction] Hides database server messages from the logs.
 */
export function errorHandler(logger, { isProduction = true } = {}) {
  // Express recognises error handlers by their four parameters.
  return function errorHandlerMiddleware(err, req, res, _next) {
    const mapped = toAppError(err);
    const log = req.log ?? logger;
    if (!mapped || mapped.status >= 500) {
      const cause = mapped?.cause ?? err;
      log.error({ err: loggable(cause, isProduction), requestId: req.id }, 'request failed');
    } else if (mapped.cause) {
      log.warn(
        { err: loggable(mapped.cause, isProduction), code: mapped.code, requestId: req.id },
        'request rejected',
      );
    }

    const status = mapped?.status ?? 500;
    const error = mapped
      ? { code: mapped.code, message: mapped.message }
      : { code: 'INTERNAL_ERROR', message: 'Something went wrong' };
    if (mapped?.details !== undefined) error.details = mapped.details;

    if (res.headersSent) return res.end();
    return res.status(status).json({ error });
  };
}
