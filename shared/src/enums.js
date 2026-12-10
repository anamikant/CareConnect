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

/** Why a member is reported. */
export const REPORT_REASONS = freeze([
  'harassment',
  'safety_concern',
  'no_show',
  'fraud',
  'inappropriate_content',
  'other',
]);

/** Default currency (ISO 4217). Money is stored as integer minor units (paise). */
export const DEFAULT_CURRENCY = 'INR';

/* Profile catalogs (plan §6.4, §6.5). Codes are stored; labels are for display. */

/** seeker_profiles.gender and provider_profiles.gender */
export const GENDERS = freeze(['female', 'male', 'non_binary', 'prefer_not_to_say']);

/** seeker_profiles.care_level */
export const CARE_LEVELS = freeze(['light', 'moderate', 'high', 'intensive']);

/** seeker_profiles.assistance_types (JSON list) */
export const ASSISTANCE_TYPES = freeze([
  'personal_care',
  'medication',
  'mobility',
  'meals',
  'housekeeping',
  'companionship',
  'transport',
  'medical_monitoring',
]);

/** provider_specializations.code */
export const SPECIALIZATIONS = freeze([
  'elderly_care',
  'child_care',
  'dementia_care',
  'disability_support',
  'post_surgery',
  'palliative_care',
  'nursing',
  'physiotherapy',
  'companionship',
  'special_needs',
]);

/** provider_service_types.code */
export const SERVICE_TYPES = freeze([
  'hourly',
  'day_care',
  'overnight',
  'live_in',
  'respite',
  'visiting',
]);

/** provider_languages.code (ISO 639-1) */
export const LANGUAGES = freeze([
  'en',
  'hi',
  'bn',
  'te',
  'mr',
  'ta',
  'ur',
  'gu',
  'kn',
  'ml',
  'pa',
  'or',
  'as',
]);

const titleCase = (code) => code.replace(/_/g, ' ').replace(/^\w/, (ch) => ch.toUpperCase());

/** Display labels for every catalog code. */
export const LABELS = Object.freeze({
  ...Object.fromEntries(
    [...GENDERS, ...CARE_LEVELS, ...ASSISTANCE_TYPES, ...SPECIALIZATIONS, ...SERVICE_TYPES].map(
      (code) => [code, titleCase(code)],
    ),
  ),
  non_binary: 'Non-binary',
  prefer_not_to_say: 'Prefer not to say',
  live_in: 'Live-in',
  day_care: 'Day care',
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  te: 'Telugu',
  mr: 'Marathi',
  ta: 'Tamil',
  ur: 'Urdu',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi',
  or: 'Odia',
  as: 'Assamese',
  harassment: 'Harassment',
  safety_concern: 'Safety concern',
  no_show: 'Did not show up',
  fraud: 'Fraud or scam',
  inappropriate_content: 'Inappropriate content',
  other: 'Something else',
  // Statuses and roles.
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  pending_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  in_progress: 'In progress',
  completed: 'Completed',
  unpaid: 'Unpaid',
  partially_paid: 'Partly paid',
  paid: 'Paid',
  refunded: 'Refunded',
  open: 'Open',
  reviewing: 'Reviewing',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  visible: 'Visible',
  hidden: 'Hidden',
  active: 'Active',
  suspended: 'Suspended',
  deleted: 'Deleted',
  approved: 'Approved',
  unsubmitted: 'Not submitted',
  seeker: 'Care seeker',
  provider: 'Care provider',
  admin: 'Admin',
});

export const labelFor = (code) => LABELS[code] ?? code;

/** Days of the week, 0 = Sunday (provider_availability_slots.day_of_week). */
export const DAYS_OF_WEEK = freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
