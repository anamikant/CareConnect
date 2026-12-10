import { createReportsRouter } from './reports.routes.js';
import { createReportsService } from './reports.service.js';

/**
 * Public API of the reports module.
 * @param {object} deps App deps plus `users`, `bookings` and `audit` services.
 */
export function createReportsModule(deps) {
  const service = createReportsService(deps);
  return {
    service,
    createRouter: (guards) => createReportsRouter({ service, guards }),
  };
}
