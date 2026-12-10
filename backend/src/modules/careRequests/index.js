import { createCareRequestsRouter } from './careRequests.routes.js';
import { createCareRequestsService } from './careRequests.service.js';

export const EXPIRE_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Public API of the care requests module.
 * @param {object} deps App deps plus `users`, `seekerProfiles`, `providerProfiles` and
 *   `bookings` (services).
 */
export function createCareRequestsModule(deps) {
  const service = createCareRequestsService(deps);
  return {
    service,
    createRouter: (guards) => createCareRequestsRouter({ service, guards }),
    /** Every 5 minutes (plan A11): overdue pending requests become `expired`. */
    expireJob: {
      name: 'expireCareRequests',
      intervalMs: EXPIRE_INTERVAL_MS,
      async run({ logger, runInBatches }) {
        const expired = await runInBatches((limit) => service.expireBatch(limit));
        if (expired) logger.info({ expired }, 'expired care requests');
        return { expired };
      },
    },
    purgeSteps: [{ name: 'care_requests', run: (limit) => service.purge(limit) }],
  };
}
