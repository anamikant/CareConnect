/**
 * Base class for every error the API reports on purpose. The error handler turns it into
 * `{ error: { code, message, details? } }` with `status` as the HTTP status. Anything that is not
 * an AppError becomes a generic 500, so internal messages never reach the client (fixes D6).
 */
export class AppError extends Error {
  /**
   * @param {number} status HTTP status code.
   * @param {string} code Stable machine-readable code, e.g. `NOT_FOUND`.
   * @param {string} message Safe, human-readable message.
   * @param {object} [options]
   * @param {unknown} [options.details] Extra safe data for the client (e.g. field errors).
   * @param {unknown} [options.cause] Underlying error, logged but never sent.
   */
  constructor(status, code, message, { details, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
