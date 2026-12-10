import { createAdminUsersRouter } from './adminUsers.routes.js';
import { createAdminUsersService } from './adminUsers.service.js';

/**
 * Public API of the adminUsers module (member account management, plan T5.2).
 * @param {object} deps App deps plus `users`, `tokens` (auth), `seekerProfiles`,
 *   `providerProfiles`, `files` and `audit`.
 */
export function createAdminUsersModule(deps) {
  const service = createAdminUsersService(deps);
  return {
    service,
    createRouter: (guards) => createAdminUsersRouter({ service, guards }),
  };
}
