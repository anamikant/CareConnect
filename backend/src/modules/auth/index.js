import { createAuthGuards } from './auth.guards.js';
import { createAuthRouter } from './auth.routes.js';
import { createAuthService } from './auth.service.js';
import { createOtpService } from './otp.service.js';
import { createTokensService } from './tokens.service.js';

export { ACCESS_COOKIE, REFRESH_COOKIE } from './cookies.js';

/**
 * Public API of the auth module.
 * @param {object} deps App deps plus `users` (the users service) and optionally
 *   `loadPermissions(userId)` (admins module) for admin tokens.
 */
export function createAuthModule(deps) {
  const { users } = deps;
  let permissionLoader = async () => [];
  const loadPermissions = (userId) => permissionLoader(userId);

  const otp = createOtpService(deps);
  const tokens = createTokensService({ ...deps, loadPermissions });
  const service = createAuthService({ ...deps, otp, tokens });
  const guards = createAuthGuards({ ...deps, tokens });

  return {
    service,
    otp,
    tokens,
    guards,
    /** The admins module plugs its permission lookup in here. */
    setPermissionLoader(fn) {
      permissionLoader = fn;
    },
    createRouter: () => createAuthRouter({ ...deps, service, guards, users, loadPermissions }),
    purgeSteps: [
      { name: 'otp_codes', run: (limit) => otp.repo.purge(limit) },
      { name: 'refresh_tokens', run: (limit) => tokens.repo.purge(limit) },
    ],
  };
}
