import { EVENTS } from '@careconnect/shared';
import { ConflictError, NotFoundError } from '../../core/errors/index.js';
import { randomToken } from '../../core/utils/crypto.js';
import { unusablePasswordHash } from '../../core/utils/password.js';
import { withTransaction } from '../../db/withTransaction.js';
import { toAdmin } from '../users/index.js';

const FROM = { suspend: 'active', reactivate: 'suspended' };
const TO = { suspend: 'suspended', reactivate: 'active' };

/**
 * Member account management for admins (plan T5.2, A19). Suspension bumps the token version and
 * revokes refresh tokens, so the next request gets 401. Deletion is soft: the row stays (bookings,
 * reviews and reports keep their foreign keys) but personal data is anonymised. Admin accounts
 * are managed by the admins module, never here. Every change is audited.
 */
export function createAdminUsersService({
  db,
  env,
  eventBus,
  users,
  tokens,
  seekerProfiles,
  providerProfiles,
  files,
  audit,
}) {
  async function lockMember(trx, id) {
    const user = await users.repo.findByIdForUpdate(id, trx);
    if (!user || user.role === 'admin') throw new NotFoundError('User not found');
    return user;
  }

  function announce(user, status) {
    eventBus?.emit(EVENTS.USER_STATUS_CHANGED, { userId: user.id, role: user.role, status });
  }

  return {
    async list(query) {
      const page = await users.list(query);
      return { items: page.items.map(toAdmin), nextCursor: page.nextCursor };
    },

    async get(id) {
      const user = await users.findById(id);
      if (!user) throw new NotFoundError('User not found');
      return toAdmin(user);
    },

    /** `suspend` (active → suspended) or `reactivate` (suspended → active). */
    async setStatus(action, actor, id, { reason }, request) {
      const user = await withTransaction(db, async (trx) => {
        const target = await lockMember(trx, id);
        if (target.status !== FROM[action]) {
          throw new ConflictError(`This account is ${target.status}`, { code: 'USER_STATE' });
        }
        await users.setStatus(id, TO[action], trx);
        if (action === 'suspend') await tokens.revokeAllForUser(id, trx);
        await audit.record(
          {
            actor,
            action: action === 'suspend' ? 'user.suspended' : 'user.reactivated',
            targetType: 'user',
            targetId: id,
            request,
            meta: { reason },
          },
          trx,
        );
        return users.findById(id, trx);
      });
      await users.invalidateAuthState(id);
      announce(user, user.status);
      return toAdmin(user);
    },

    /** Soft delete (A19): anonymise the user and their profile, end every session. */
    async remove(actor, id, { reason }, request) {
      const passwordHash = await unusablePasswordHash(env.auth.bcryptRounds, randomToken(32));
      const { user, photoKeys } = await withTransaction(db, async (trx) => {
        const target = await lockMember(trx, id);
        if (target.status === 'deleted') {
          throw new ConflictError('This account is already deleted', { code: 'USER_STATE' });
        }
        await users.updateColumns(
          id,
          {
            name: 'Deleted user',
            email: `deleted-${id}@deleted.invalid`,
            phone: null,
            password_hash: passwordHash,
            status: 'deleted',
            deleted_at: new Date(),
            token_version: db.raw('token_version + 1'),
          },
          trx,
        );
        await tokens.revokeAllForUser(id, trx);
        const profile =
          target.role === 'provider'
            ? await providerProfiles.anonymize(id, trx)
            : await seekerProfiles.anonymize(id, trx);
        await audit.record(
          {
            actor,
            action: 'user.deleted',
            targetType: 'user',
            targetId: id,
            request,
            meta: { reason, role: target.role },
          },
          trx,
        );
        return {
          user: await users.findById(id, trx),
          photoKeys: [profile.photoKey].filter(Boolean),
        };
      });
      await users.invalidateAuthState(id);
      for (const key of photoKeys) {
        await files.remove(key);
      }
      announce(user, 'deleted');
      return toAdmin(user);
    },
  };
}
