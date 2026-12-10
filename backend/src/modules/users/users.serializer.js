/** `users` rows → DTOs. Never includes `password_hash` or `token_version`. */

/** The signed-in user's own view. */
export function toSelf(user, { permissions } = {}) {
  const dto = {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.email_verified_at,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
  };
  if (user.role === 'admin') dto.permissions = permissions ?? [];
  return dto;
}

/** Admin user-management view (plan §8.3: minimum fields). */
export function toAdmin(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.email_verified_at,
    lastLoginAt: user.last_login_at,
    deletedAt: user.deleted_at,
    createdAt: user.created_at,
  };
}

/** Another party's view: a name only. */
export function toPublicName(user) {
  return { id: user.id, name: user.name };
}

/** First name only (care requests before confirmation, plan §7). */
export function firstName(name) {
  return (
    String(name ?? '')
      .trim()
      .split(/\s+/)[0] ?? ''
  );
}
