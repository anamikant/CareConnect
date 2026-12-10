/**
 * Wraps an async route handler so a rejected promise reaches the error handler.
 * Express 5 already forwards rejections; the wrapper keeps intent explicit and also
 * covers handlers passed to code that is not Express-aware.
 */
export function asyncHandler(fn) {
  return function asyncRoute(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}
