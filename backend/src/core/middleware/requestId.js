import { randomUUID } from 'node:crypto';

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Gives every request an id (`req.id`) and echoes it in `X-Request-Id`. A well-formed id from an
 * upstream proxy is kept so logs can be correlated; anything else is replaced.
 */
export function requestId() {
  return function requestIdMiddleware(req, res, next) {
    const incoming = req.get('x-request-id');
    req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  };
}
