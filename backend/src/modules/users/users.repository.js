import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/**
 * All SQL for `users` (plan §6.1). `password_hash` is only returned by the `*WithPassword`
 * functions. Every function accepts an optional transaction.
 */

const PUBLIC_COLUMNS = [
  'id',
  'email',
  'name',
  'phone',
  'role',
  'status',
  'email_verified_at',
  'token_version',
  'last_login_at',
  'deleted_at',
  'created_at',
  'updated_at',
];

export function createUsersRepository(db) {
  const q = (trx) => (trx ?? db)('users');

  return {
    findById(id, trx) {
      return q(trx).select(PUBLIC_COLUMNS).where({ id }).first();
    },

    findByIdForUpdate(id, trx) {
      return q(trx).select(PUBLIC_COLUMNS).where({ id }).forUpdate().first();
    },

    findManyByIds(ids) {
      return ids.length ? q().select(PUBLIC_COLUMNS).whereIn('id', ids) : Promise.resolve([]);
    },

    findByEmail(email, trx) {
      return q(trx).select(PUBLIC_COLUMNS).where({ email }).first();
    },

    findByIdWithPassword(id, trx) {
      return q(trx)
        .select([...PUBLIC_COLUMNS, 'password_hash'])
        .where({ id })
        .first();
    },

    findByEmailWithPassword(email, trx) {
      return q(trx)
        .select([...PUBLIC_COLUMNS, 'password_hash'])
        .where({ email })
        .first();
    },

    findAuthState(id, trx) {
      return q(trx).select(['id', 'role', 'status', 'token_version']).where({ id }).first();
    },

    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },

    update(id, changes, trx) {
      return q(trx).where({ id }).update(changes);
    },

    updatePassword(id, passwordHash, trx) {
      return q(trx)
        .where({ id })
        .update({ password_hash: passwordHash, token_version: db.raw('token_version + 1') });
    },

    bumpTokenVersion(id, trx) {
      return q(trx)
        .where({ id })
        .update({ token_version: db.raw('token_version + 1') });
    },

    /** Admin list: keyset page, newest first. The email filter is a prefix (uses the unique index). */
    async list({ role, status, email, cursor, limit }) {
      const query = q().select(PUBLIC_COLUMNS);
      if (role) query.where({ role });
      if (status) query.where({ status });
      if (email) query.where('email', 'like', `${email.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
      return toKeysetPage(await applyKeyset(query, { cursor, limit }), limit);
    },

    touchLastLogin(id, trx) {
      return q(trx).where({ id }).update({ last_login_at: new Date() });
    },
  };
}
