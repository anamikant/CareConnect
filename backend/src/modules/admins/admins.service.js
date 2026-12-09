import { ALL_PERMISSIONS, PERMISSIONS } from '@careconnect/shared';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/errors/index.js';
import { randomToken } from '../../core/utils/crypto.js';
import { unusablePasswordHash } from '../../core/utils/password.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createAdminsRepository } from './admins.repository.js';

/**
 * Admin provisioning and least-privilege permissions (plan A8, §8.3). Admins only come from
 * `seed-admin` or from an invite by an admin holding `admins.manage`. Every change is audited.
 */
export function createAdminsService({ db, env, mailer, users, audit, otp }) {
  const repo = createAdminsRepository(db);

  async function assertNotLastManager(targetId, nextPermissions, trx) {
    if (nextPermissions.includes(PERMISSIONS.ADMINS_MANAGE)) return;
    const holders = await repo.holdersForUpdate(PERMISSIONS.ADMINS_MANAGE, trx);
    if (holders.includes(targetId) && holders.length === 1) {
      throw new ConflictError('At least one admin must keep the admins.manage permission', {
        code: 'LAST_ADMIN_MANAGER',
      });
    }
  }

  return {
    repo,

    getPermissions: (userId) => repo.listFor(userId),

    async grantAllPermissions(userId) {
      await withTransaction(db, async (trx) => {
        await repo.replace(userId, [...ALL_PERMISSIONS], trx);
        await audit.record(
          {
            actor: null,
            action: 'admin.created',
            targetType: 'user',
            targetId: userId,
            meta: { via: 'seed' },
          },
          trx,
        );
      });
      await users.bumpTokenVersion(userId);
    },

    async list() {
      const admins = await repo.listAdmins();
      const perms = await repo.listForMany(admins.map((a) => a.id));
      return admins.map((admin) => ({ ...admin, permissions: perms.get(admin.id) ?? [] }));
    },

    /** Creates (or re-invites) a pending admin and emails them a one-time code. */
    async invite(actor, { email, name, permissions }, request) {
      const existing = await users.findByEmail(email);
      const pending = existing?.role === 'admin' && !existing.email_verified_at;
      if (existing && !pending) {
        throw new ConflictError('This email already has an account', { code: 'EMAIL_IN_USE' });
      }
      const admin = await withTransaction(db, async (trx) => {
        const user =
          existing ??
          (await users.create(
            {
              email,
              name,
              phone: null,
              passwordHash: await unusablePasswordHash(env.auth.bcryptRounds, randomToken(32)),
              role: 'admin',
              emailVerifiedAt: null,
            },
            trx,
          ));
        await repo.replace(user.id, permissions, trx);
        await audit.record(
          {
            actor,
            action: existing ? 'admin.invite.resent' : 'admin.created',
            targetType: 'user',
            targetId: user.id,
            request,
            meta: { permissions },
          },
          trx,
        );
        return user;
      });
      const code = await otp.issue(email, 'admin_invite');
      const inviter = await users.findById(actor.id);
      await mailer.send({
        to: email,
        template: 'admin-invite',
        data: {
          inviterName: inviter?.name ?? 'An administrator',
          code,
          acceptUrl: `${env.appUrl}/admin/accept-invite`,
        },
      });
      return { ...admin, permissions };
    },

    /** `register/complete` handler for `purpose=admin_invite`: the invitee sets their details. */
    async completeInvite({ email, name, phone, passwordHash }) {
      const user = await users.findByEmail(email);
      if (!user || user.role !== 'admin' || user.email_verified_at || user.status !== 'active') {
        throw new BadRequestError('This invitation is no longer valid', { code: 'INVITE_INVALID' });
      }
      await users.updateColumns(user.id, {
        name,
        phone,
        password_hash: passwordHash,
        email_verified_at: new Date(),
        token_version: db.raw('token_version + 1'),
      });
      return users.findById(user.id);
    },

    async setPermissions(actor, targetId, permissions, request) {
      const before = await withTransaction(db, async (trx) => {
        const target = await users.findById(targetId, trx);
        if (!target || target.role !== 'admin' || target.status === 'deleted') {
          throw new NotFoundError('Admin not found');
        }
        const previous = await repo.listFor(targetId, trx);
        await assertNotLastManager(targetId, permissions, trx);
        await repo.replace(targetId, permissions, trx);
        await audit.record(
          {
            actor,
            action: 'admin.permissions.updated',
            targetType: 'user',
            targetId,
            request,
            meta: { before: previous, after: permissions },
          },
          trx,
        );
        return previous;
      });
      // New permissions take effect on the target's next token refresh.
      await users.bumpTokenVersion(targetId);
      return { before, after: permissions };
    },
  };
}
