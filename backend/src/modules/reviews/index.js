import { createReviewsRouter } from './reviews.routes.js';
import { createReviewsService } from './reviews.service.js';

/**
 * Public API of the reviews module.
 * @param {object} deps App deps plus `bookings`, `providerProfiles` and `audit` (services).
 */
export function createReviewsModule(deps) {
  const service = createReviewsService(deps);
  return { service, createRouter: (guards) => createReviewsRouter({ service, guards }) };
}
