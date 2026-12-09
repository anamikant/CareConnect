import { NotFoundError } from '../errors/index.js';

export function notFound() {
  return function notFoundMiddleware(_req, _res, next) {
    next(new NotFoundError('Route not found'));
  };
}
