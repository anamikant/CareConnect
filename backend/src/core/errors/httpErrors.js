import { AppError } from './AppError.js';

/** 400: the request is malformed in a way that is not a field-level validation problem. */
export class BadRequestError extends AppError {
  constructor(message = 'Bad request', options = {}) {
    super(400, options.code ?? 'BAD_REQUEST', message, options);
  }
}

/** 400 with field errors from Zod (`details` is a list of `{ path, message }`). */
export class ValidationError extends AppError {
  constructor(details, message = 'Some fields are invalid') {
    super(400, 'VALIDATION_ERROR', message, { details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', options = {}) {
    super(401, options.code ?? 'UNAUTHORIZED', message, options);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have access to this resource', options = {}) {
    super(403, options.code ?? 'FORBIDDEN', message, options);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', options = {}) {
    super(404, options.code ?? 'NOT_FOUND', message, options);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'The request conflicts with the current state', options = {}) {
    super(409, options.code ?? 'CONFLICT', message, options);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Request body is too large', options = {}) {
    super(413, options.code ?? 'PAYLOAD_TOO_LARGE', message, options);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests, please try again later', options = {}) {
    super(429, options.code ?? 'TOO_MANY_REQUESTS', message, options);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable', options = {}) {
    super(503, options.code ?? 'SERVICE_UNAVAILABLE', message, options);
  }
}
