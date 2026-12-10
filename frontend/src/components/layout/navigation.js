import { PERMISSIONS } from '@careconnect/shared';

/**
 * Sidebar entries per role. Admin entries name the permission they need and are hidden without it
 * (plan T5.3). Feature tasks add their entries here.
 */
export const NAVIGATION = {
  seeker: [
    { to: '/seeker', label: 'Overview', end: true },
    { to: '/seeker/search', label: 'Find care' },
    { to: '/seeker/requests', label: 'Requests' },
    { to: '/seeker/bookings', label: 'Bookings' },
    { to: '/seeker/reviews', label: 'My reviews' },
    { to: '/seeker/profile', label: 'My profile' },
    { to: '/seeker/verification', label: 'Verification' },
  ],
  provider: [
    { to: '/provider', label: 'Overview', end: true },
    { to: '/provider/requests', label: 'Requests' },
    { to: '/provider/bookings', label: 'Bookings' },
    { to: '/provider/profile', label: 'My profile' },
    { to: '/provider/verification', label: 'Verification' },
  ],
  admin: [
    { to: '/admin', label: 'Overview', end: true },
    {
      to: '/admin/verifications',
      label: 'Verifications',
      permission: PERMISSIONS.VERIFICATION_REVIEW,
    },
    { to: '/admin/users', label: 'Users', permission: PERMISSIONS.USERS_READ },
    { to: '/admin/bookings', label: 'Bookings', permission: PERMISSIONS.BOOKINGS_READ },
    { to: '/admin/reports', label: 'Reports', permission: PERMISSIONS.REPORTS_MANAGE },
    { to: '/admin/reviews', label: 'Reviews', permission: PERMISSIONS.REVIEWS_MODERATE },
    { to: '/admin/audit-log', label: 'Audit log', permission: PERMISSIONS.AUDIT_READ },
    { to: '/admin/admins', label: 'Admins', permission: PERMISSIONS.ADMINS_MANAGE },
  ],
};

export function navigationFor(user) {
  const items = NAVIGATION[user?.role] ?? [];
  if (user?.role !== 'admin') return items;
  const held = new Set(user.permissions ?? []);
  return items.filter((item) => !item.permission || held.has(item.permission));
}

export { PERMISSIONS };
