import { createAdminsRouter } from './admins.routes.js';
import { createAdminsService } from './admins.service.js';

/**
 * Public API of the admins module.
 * @param {object} deps App deps plus `users`, `audit` (services) and `otp` (auth's OTP service).
 */
export function createAdminsModule(deps) {
  const service = createAdminsService(deps);
  return {
    service,
    createRouter: (guards) => createAdminsRouter({ service, guards }),
  };
}
