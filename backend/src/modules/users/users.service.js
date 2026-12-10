import { NotFoundError } from '../../core/errors/index.js';
import { createUsersRepository } from './users.repository.js';

/** Auth state (status, token version) is cached briefly so `authenticate` rarely hits MySQL. */
export const AUTH_STATE_TTL_SECONDS = 60;
const authStateKey = (id) => `authstate:${id}`;

/**
 * Users business rules. Other modules call this service, never the repository.
 * @param {object} deps
 * @param {import('knex').Knex} deps.db
 * @param {object} deps.cache
 */
export function createUsersService({ db, cache }) {
  const repo = createUsersRepository(db);

  async function invalidateAuthState(id) {
    await cache.del(authStateKey(id));
  }

  return {
    repo,

    findById: (id, trx) => repo.findById(id, trx),
    findByEmail: (email, trx) => repo.findByEmail(email, trx),
    /** Users by id, as a Map (missing ids are absent). */
    async findManyByIds(ids) {
      const rows = await repo.findManyByIds([...new Set(ids)]);
      return new Map(rows.map((row) => [row.id, row]));
    },
    findByEmailWithPassword: (email, trx) => repo.findByEmailWithPassword(email, trx),
    findByIdWithPassword: (id, trx) => repo.findByIdWithPassword(id, trx),

    async getById(id, trx) {
      const user = await repo.findById(id, trx);
      if (!user) throw new NotFoundError('User not found');
      return user;
    },

    /** Inserts a user; a duplicate email or phone surfaces as ER_DUP_ENTRY (→ 409). */
    async create({ email, name, phone, passwordHash, role, emailVerifiedAt = new Date() }, trx) {
      const id = await repo.insert(
        {
          email,
          name,
          phone: phone ?? null,
          password_hash: passwordHash,
          role,
          email_verified_at: emailVerifiedAt,
        },
        trx,
      );
      return repo.findById(id, trx);
    },

    /** `{ id, role, status, tokenVersion }` or null; cached for 60 s. */
    async getAuthState(id) {
      const cached = await cache.get(authStateKey(id));
      if (cached) return cached;
      const row = await repo.findAuthState(id);
      if (!row) return null;
      const state = {
        id: row.id,
        role: row.role,
        status: row.status,
        tokenVersion: row.token_version,
      };
      await cache.set(authStateKey(id), state, AUTH_STATE_TTL_SECONDS);
      return state;
    },

    invalidateAuthState,

    async updateMe(id, { name, phone }) {
      const changes = {};
      if (name !== undefined) changes.name = name;
      if (phone !== undefined) changes.phone = phone;
      await repo.update(id, changes);
      return repo.findById(id);
    },

    /** Sets a new password hash and bumps the token version (every access token dies). */
    async setPassword(id, passwordHash, trx) {
      await repo.updatePassword(id, passwordHash, trx);
      await invalidateAuthState(id);
    },

    async bumpTokenVersion(id, trx) {
      await repo.bumpTokenVersion(id, trx);
      await invalidateAuthState(id);
    },

    /** Changes `status` and bumps the token version so the change applies at once. */
    async setStatus(id, status, trx) {
      await repo.update(id, { status, token_version: db.raw('token_version + 1') }, trx);
      await invalidateAuthState(id);
    },

    /** Raw column update for owners that already validated the change (e.g. anonymisation). */
    async updateColumns(id, changes, trx) {
      await repo.update(id, changes, trx);
      await invalidateAuthState(id);
    },

    touchLastLogin: (id) => repo.touchLastLogin(id),

    /** Admin user list (plan T5.2): keyset page filtered by role, status and email prefix. */
    list: (filters) => repo.list(filters),
  };
}
