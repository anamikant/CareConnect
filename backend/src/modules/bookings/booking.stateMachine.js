import { EVENTS } from '@careconnect/shared';

/**
 * Booking state machine (plan §6.9). Creation (→ pending_confirmation) happens only inside the
 * care request accept transaction. Every transition is one conditional UPDATE.
 */
export const TRANSITIONS = Object.freeze({
  confirm: {
    from: ['pending_confirmation'],
    to: 'confirmed',
    roles: ['seeker'],
    eventType: 'confirmed',
    event: EVENTS.BOOKING_CONFIRMED,
  },
  start: {
    from: ['confirmed'],
    to: 'in_progress',
    roles: ['provider'],
    eventType: 'started',
    event: EVENTS.BOOKING_STARTED,
    // Care cannot start before the first day (UTC date).
    requiresStartDateReached: true,
  },
  complete: {
    from: ['in_progress'],
    to: 'completed',
    roles: ['provider'],
    eventType: 'completed',
    event: EVENTS.BOOKING_COMPLETED,
  },
  cancel: {
    from: ['pending_confirmation', 'confirmed'],
    to: 'cancelled',
    roles: ['seeker', 'provider'],
    eventType: 'cancelled',
    event: EVENTS.BOOKING_CANCELLED,
    requiresReason: true,
  },
});

export const TERMINAL = Object.freeze(['completed', 'cancelled']);
/** Statuses in which terms may change through a proposal. */
export const CHANGEABLE = Object.freeze(['pending_confirmation', 'confirmed']);
/** Statuses in which the seeker may edit requirements and emergency instructions. */
export const REQUIREMENTS_EDITABLE = Object.freeze([
  'pending_confirmation',
  'confirmed',
  'in_progress',
]);
/** Statuses in which the provider may update the payment status. */
export const PAYMENT_EDITABLE = Object.freeze(['confirmed', 'in_progress', 'completed']);
/** Statuses from which contact details and the exact address are shown (plan §7). */
export const CONTACT_VISIBLE = Object.freeze(['confirmed', 'in_progress', 'completed']);

/** Party role of `userId` in `booking`, or null. */
export function partyRole(booking, userId) {
  if (booking.seeker_id === userId) return 'seeker';
  if (booking.provider_id === userId) return 'provider';
  return null;
}

/** `total = hourly_rate × hours_per_day × duration_days` (paise, plan A13). */
export function totalFor({ hourlyRate, hoursPerDay, durationDays }) {
  return hourlyRate * hoursPerDay * durationDays;
}

/** `YYYY-MM-DD` + `days - 1`. */
export function endDateFor(startDate, durationDays) {
  const date = new Date(`${startDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + durationDays - 1);
  return date.toISOString().slice(0, 10);
}
