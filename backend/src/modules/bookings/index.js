import { createBookingsRouter } from './bookings.routes.js';
import { createBookingsService } from './bookings.service.js';

export { TRANSITIONS } from './booking.stateMachine.js';

/**
 * Public API of the bookings module.
 * @param {object} deps App deps plus `users` (service).
 */
export function createBookingsModule(deps) {
  const service = createBookingsService(deps);
  return {
    service,
    createRouter: (guards) => createBookingsRouter({ service, guards }),
    purgeSteps: [
      { name: 'booking_change_proposals', run: (limit) => service.purgeProposals(limit) },
    ],
  };
}
