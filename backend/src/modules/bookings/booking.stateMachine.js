import {
  BOOKING_CHANGEABLE,
  BOOKING_CONTACT_VISIBLE,
  BOOKING_PAYMENT_EDITABLE,
  BOOKING_REQUIREMENTS_EDITABLE,
  BOOKING_TRANSITIONS,
  EVENTS,
} from '@careconnect/shared';

/**
 * Booking state machine (plan §6.9). Who may move a booking from which status comes from the
 * shared rules (the UI uses the same table); this file adds the event names and guards. Creation
 * (→ pending_confirmation) happens only inside the care request accept transaction. Every
 * transition is one conditional UPDATE.
 */
export const TRANSITIONS = Object.freeze({
  confirm: {
    ...BOOKING_TRANSITIONS.confirm,
    eventType: 'confirmed',
    event: EVENTS.BOOKING_CONFIRMED,
  },
  start: {
    ...BOOKING_TRANSITIONS.start,
    eventType: 'started',
    event: EVENTS.BOOKING_STARTED,
    // Care cannot start before the first day (UTC date).
    requiresStartDateReached: true,
  },
  complete: {
    ...BOOKING_TRANSITIONS.complete,
    eventType: 'completed',
    event: EVENTS.BOOKING_COMPLETED,
  },
  cancel: {
    ...BOOKING_TRANSITIONS.cancel,
    eventType: 'cancelled',
    event: EVENTS.BOOKING_CANCELLED,
    requiresReason: true,
  },
});

export const TERMINAL = Object.freeze(['completed', 'cancelled']);
export const CHANGEABLE = BOOKING_CHANGEABLE;
export const REQUIREMENTS_EDITABLE = BOOKING_REQUIREMENTS_EDITABLE;
export const PAYMENT_EDITABLE = BOOKING_PAYMENT_EDITABLE;
export const CONTACT_VISIBLE = BOOKING_CONTACT_VISIBLE;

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
