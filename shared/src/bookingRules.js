/**
 * Booking transitions (plan §6.9), shared so the API and the UI agree on who may do what and when.
 * The backend adds events and guards on top (`bookings/booking.stateMachine.js`).
 */
export const BOOKING_TRANSITIONS = Object.freeze({
  confirm: { from: ['pending_confirmation'], to: 'confirmed', roles: ['seeker'] },
  start: { from: ['confirmed'], to: 'in_progress', roles: ['provider'] },
  complete: { from: ['in_progress'], to: 'completed', roles: ['provider'] },
  cancel: {
    from: ['pending_confirmation', 'confirmed'],
    to: 'cancelled',
    roles: ['seeker', 'provider'],
  },
});

/** Statuses in which terms may change through a proposal. */
export const BOOKING_CHANGEABLE = Object.freeze(['pending_confirmation', 'confirmed']);
/** Statuses in which the seeker may edit requirements and emergency instructions. */
export const BOOKING_REQUIREMENTS_EDITABLE = Object.freeze([
  'pending_confirmation',
  'confirmed',
  'in_progress',
]);
/** Statuses in which the provider may update the payment status. */
export const BOOKING_PAYMENT_EDITABLE = Object.freeze(['confirmed', 'in_progress', 'completed']);
/** Statuses from which contact details and the exact address are shown (plan §7). */
export const BOOKING_CONTACT_VISIBLE = Object.freeze(['confirmed', 'in_progress', 'completed']);

/** Actions `role` may take on a booking in `status`. */
export function bookingActionsFor(status, role) {
  return Object.entries(BOOKING_TRANSITIONS)
    .filter(([, rule]) => rule.from.includes(status) && rule.roles.includes(role))
    .map(([action]) => action);
}
