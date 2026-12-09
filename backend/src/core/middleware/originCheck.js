import { ForbiddenError } from '../errors/index.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(value) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF defence for cookie auth (plan A6): every state-changing request that a browser sends must
 * come from an allowlisted origin. Browsers always attach `Origin` to cross-site POSTs, so a
 * request carrying neither `Origin` nor `Referer` is not a browser CSRF and is allowed (CLI and
 * server clients). `Origin: null` (sandboxed frames, privacy redirects) is rejected.
 * @param {string[]} allowedOrigins
 */
export function originCheck(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return function originCheckMiddleware(req, _res, next) {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get('origin');
    const referer = req.get('referer');
    if (origin === undefined && referer === undefined) return next();
    const source = origin !== undefined ? (origin === 'null' ? null : origin) : originOf(referer);
    if (source && allowed.has(source)) return next();
    return next(new ForbiddenError('Cross-site request blocked', { code: 'CSRF_ORIGIN_MISMATCH' }));
  };
}
