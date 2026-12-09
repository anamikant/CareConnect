/** All SQL for `admin_permissions` (plan §6.1, owned by the admins module). */
export function createAdminsRepository(db) {
  const q = (trx) => (trx ?? db)('admin_permissions');

  return {
    async listFor(userId, trx) {
      const rows = await q(trx)
        .select('permission')
        .where({ user_id: userId })
        .orderBy('permission');
      return rows.map((row) => row.permission);
    },

    async listForMany(userIds, trx) {
      if (!userIds.length) return new Map();
      const rows = await q(trx).select('user_id', 'permission').whereIn('user_id', userIds);
      const map = new Map(userIds.map((id) => [id, []]));
      for (const row of rows) map.get(row.user_id)?.push(row.permission);
      return map;
    },

    async replace(userId, permissions, trx) {
      await q(trx).where({ user_id: userId }).del();
      if (permissions.length) {
        await q(trx).insert(permissions.map((permission) => ({ user_id: userId, permission })));
      }
    },

    /** Active admins holding `permission`, locked for the rest of the transaction. */
    async holdersForUpdate(permission, trx) {
      const rows = await (trx ?? db)('admin_permissions as ap')
        .join('users as u', 'u.id', 'ap.user_id')
        .where({ 'ap.permission': permission, 'u.status': 'active', 'u.role': 'admin' })
        .select('ap.user_id')
        .forUpdate();
      return rows.map((row) => row.user_id);
    },

    /** Every admin account (no personal data beyond name and email). */
    listAdmins() {
      return db('users')
        .select('id', 'email', 'name', 'status', 'email_verified_at', 'last_login_at', 'created_at')
        .where({ role: 'admin' })
        .whereNot({ status: 'deleted' })
        .orderBy('id');
    },
  };
}
