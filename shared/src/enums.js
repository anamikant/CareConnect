/**
 * Enumerations shared by the backend and frontend.
 * Each list mirrors a MySQL ENUM column in the data model, so the two must change together
 * (a migration plus an edit here).
 */

const freeze = (values) => Object.freeze([...values]);

/** users.role */
export const ROLES = freeze(['seeker', 'provider', 'admin']);
/** Roles a visitor may pick during public registration. Admin is never one of them. */
export const PUBLIC_ROLES = freeze(['seeker', 'provider']);

/** users.status */
export const USER_STATUSES = freeze(['active', 'suspended', 'deleted']);

/** otp_codes.purpose */
export const OTP_PURPOSES = freeze(['register', 'reset_password', 'admin_invite']);

/** seeker_profiles.verification_status and provider_profiles.verification_status */
export const PROFILE_VERIFICATION_STATUSES = freeze([
  'unsubmitted',
  'pending',
  'approved',
  'rejected',
  'expired',
]);

/** verifications.status */
export const VERIFICATION_STATUSES = freeze(['pending', 'approved', 'rejected']);

/** verifications.document_type */
export const DOCUMENT_TYPES = freeze([
  'aadhaar_masked',
  'pan',
  'passport',
  'driving_licence',
  'voter_id',
]);

/** care_requests.status */
export const CARE_REQUEST_STATUSES = freeze([
  'pending',
  'accepted',
  'rejected',
  'cancelled',
  'expired',
]);

/** bookings.status */
export const BOOKING_STATUSES = freeze([
  'pending_confirmation',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
]);

/** bookings.payment_status */
export const PAYMENT_STATUSES = freeze(['unpaid', 'partially_paid', 'paid', 'refunded']);

/** booking_change_proposals.status */
export const CHANGE_PROPOSAL_STATUSES = freeze(['open', 'accepted', 'rejected', 'expired']);

/** booking_events.type */
export const BOOKING_EVENT_TYPES = freeze([
  'created',
  'confirmed',
  'started',
  'completed',
  'cancelled',
  'change_proposed',
  'change_accepted',
  'change_rejected',
  'requirements_updated',
  'payment_updated',
]);

/** reviews.status */
export const REVIEW_STATUSES = freeze(['visible', 'hidden']);

/** reports.status */
export const REPORT_STATUSES = freeze(['open', 'reviewing', 'resolved', 'dismissed']);

/** Default currency (ISO 4217). Money is stored as integer minor units (paise). */
export const DEFAULT_CURRENCY = 'INR';
