import { UnauthorizedError } from '../../core/errors/index.js';
import { consumeLimit, requirePermission, requireRole } from '../../core/middleware/index.js';
import { ACCESS_COOKIE } from './cookies.js';

/**
 * `authenticate` (plan §8.1): reads `cc_at`, verifies it, and rejects users who are not active or
 * whose token version changed (logout-all, password change, suspension). Sets
 * `req.user = { id, role, permissions }` and applies the per-user API rate limit.
 * `requireRole` and `requirePermission` are re-exported so routers get every guard in one object.
 */
export function createAuthGuards({ tokens, users, cache, env }) {
  async function authenticate(req, _res, next) {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) throw new UnauthorizedError('Authentication required', { code: 'UNAUTHENTICATED' });
    const claims = tokens.verifyAccess(token);
    const state = await users.getAuthState(claims.sub);
    if (!state || state.status !== 'active' || state.tokenVersion !== claims.tv) {
      throw new UnauthorizedError('Your session has ended, please sign in again', {
        code: 'SESSION_REVOKED',
      });
    }
    req.user = { id: state.id, role: state.role, permissions: claims.perms ?? [] };
    // Long-lived responses (the SSE stream) end when the access token would expire.
    req.accessExpiresAt = claims.exp ? claims.exp * 1000 : null;
    await consumeLimit(cache, { name: 'api', id: state.id, max: env.rateLimits.apiPerMinute });
    return next();
  }

  return { authenticate, requireRole, requirePermission };
}
