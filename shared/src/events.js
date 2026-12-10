/**
 * Domain event names published on the backend event bus (plan A15).
 * Modules emit these for side effects (notifications, cache invalidation, ratings)
 * instead of importing each other, which keeps the dependency graph acyclic.
 */
export const EVENTS = Object.freeze({
  USER_REGISTERED: 'user.registered',
  USER_STATUS_CHANGED: 'user.statusChanged',

  SEEKER_PROFILE_UPDATED: 'seekerProfile.updated',
  PROVIDER_PROFILE_UPDATED: 'providerProfile.updated',

  VERIFICATION_SUBMITTED: 'verification.submitted',
  VERIFICATION_DECIDED: 'verification.decided',

  CARE_REQUEST_CREATED: 'careRequest.created',
  CARE_REQUEST_ACCEPTED: 'careRequest.accepted',
  CARE_REQUEST_REJECTED: 'careRequest.rejected',
  CARE_REQUEST_CANCELLED: 'careRequest.cancelled',
  CARE_REQUEST_EXPIRED: 'careRequest.expired',

  BOOKING_CREATED: 'booking.created',
  BOOKING_CONFIRMED: 'booking.confirmed',
  BOOKING_STARTED: 'booking.started',
  BOOKING_COMPLETED: 'booking.completed',
  BOOKING_CANCELLED: 'booking.cancelled',
  BOOKING_CHANGE_PROPOSED: 'booking.change_proposed',
  BOOKING_CHANGE_RESOLVED: 'booking.change_resolved',
});

export const EVENT_NAMES = Object.freeze(Object.values(EVENTS));
