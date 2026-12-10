/**
 * Fine-grained admin permissions (plan §8.3), stored per admin in `admin_permissions`.
 * The first super admin (scripts/seed-admin.js) receives every permission;
 * invited admins receive only the ones they are assigned.
 */
export const PERMISSIONS = Object.freeze({
  VERIFICATION_REVIEW: 'verification.review',
  USERS_READ: 'users.read',
  USERS_MANAGE: 'users.manage',
  BOOKINGS_READ: 'bookings.read',
  REPORTS_MANAGE: 'reports.manage',
  REVIEWS_MODERATE: 'reviews.moderate',
  ANALYTICS_READ: 'analytics.read',
  AUDIT_READ: 'audit.read',
  ADMINS_MANAGE: 'admins.manage',
});

export const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

/** True when `value` is a known permission string. */
export const isPermission = (value) => ALL_PERMISSIONS.includes(value);
