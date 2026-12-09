/** Where each role lands after signing in. */
export const HOME_BY_ROLE = { seeker: '/seeker', provider: '/provider', admin: '/admin' };

export function homePathFor(user) {
  return HOME_BY_ROLE[user?.role] ?? '/';
}
