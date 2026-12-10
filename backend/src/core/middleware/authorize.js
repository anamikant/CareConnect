import { ForbiddenError, UnauthorizedError } from '../errors/index.js';

/**
 * Role and permission guards (plan §8.3). They run after `authenticate`, which sets
 * `req.user = { id, role, permissions }`. Authorization is always enforced on the server.
 */

export function requireRole(...roles) {
  const allowed = new Set(roles);
  return function requireRoleMiddleware(req, _res, next) {
    if (!req.user) return next(new UnauthorizedError());
    if (!allowed.has(req.user.role)) return next(new ForbiddenError());
    return next();
  };
}

/** Admin with every listed permission. */
export function requirePermission(...permissions) {
  return function requirePermissionMiddleware(req, _res, next) {
    if (!req.user) return next(new UnauthorizedError());
    const held = new Set(req.user.role === 'admin' ? req.user.permissions : []);
    if (!permissions.every((p) => held.has(p))) {
      return next(new ForbiddenError('You do not have permission for this action'));
    }
    return next();
  };
}
