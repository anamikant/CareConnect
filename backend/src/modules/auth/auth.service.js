import { EVENTS } from '@careconnect/shared';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../../core/errors/index.js';
import { consumeLimit } from '../../core/middleware/index.js';
import { hashPassword, verifyPassword } from '../../core/utils/password.js';
import { withTransaction } from '../../db/withTransaction.js';
import { invalidOtp, OTP_TTL_MINUTES } from './otp.service.js';

/** Per-email limits on top of the per-IP route limits (plan §8.2). */
const LOGIN_ATTEMPTS_PER_EMAIL_PER_MIN = 10;

const invalidCredentials = () =>
  new UnauthorizedError('Incorrect email or password', { code: 'INVALID_CREDENTIALS' });

/**
 * Registration, login, refresh, logout and password reset (plan A7, §8.1).
 * `register/start` and `password/forgot` behave identically for known and unknown emails.
 *
 * `completeHandlers` lets other modules finish registrations of other purposes (the admins module
 * registers `admin_invite`).
 */
export function createAuthService({ db, env, mailer, cache, eventBus, users, otp, tokens }) {
  const rounds = env.auth.bcryptRounds;
  const completeHandlers = new Map();

  async function sendOtp(email, purpose, code) {
    await mailer.send({
      to: email,
      template: 'otp',
      data: { code, purpose, expiresInMinutes: OTP_TTL_MINUTES },
    });
  }

  async function startSession(user, meta, trx) {
    const session = await tokens.issueSession(user, meta, trx);
    await users.touchLastLogin(user.id);
    return { user, ...session };
  }

  return {
    /** Registers how a registration token of another purpose is completed. */
    registerCompleteHandler(purpose, handler) {
      completeHandlers.set(purpose, handler);
    },

    async registerStart(email) {
      const existing = await users.findByEmail(email);
      if (existing) {
        await otp.issue(email, 'register', { deliverable: false });
        await mailer.send({
          to: email,
          template: 'account-exists',
          data: { loginUrl: `${env.appUrl}/login` },
        });
        return;
      }
      const code = await otp.issue(email, 'register');
      await sendOtp(email, 'register', code);
    },

    async registerVerify(email, code, purpose = 'register') {
      await otp.verify(email, purpose, code);
      return { registrationToken: tokens.signRegistrationToken(email, purpose) };
    },

    async registerComplete({ registrationToken, name, phone, password, role }, meta) {
      const claims = tokens.verifyRegistrationToken(registrationToken);
      const passwordHash = await hashPassword(password, rounds);

      if (claims.purpose !== 'register') {
        const handler = completeHandlers.get(claims.purpose);
        if (!handler) throw new BadRequestError('Unsupported registration', { code: 'BAD_TOKEN' });
        const user = await handler({ email: claims.email, name, phone, passwordHash });
        return startSession(user, meta);
      }

      if (!role) {
        throw new BadRequestError('Choose seeker or provider', {
          code: 'VALIDATION_ERROR',
          details: [{ path: 'body.role', message: 'Choose seeker or provider' }],
        });
      }
      const result = await withTransaction(db, async (trx) => {
        const user = await users.create(
          { email: claims.email, name, phone, passwordHash, role },
          trx,
        );
        const session = await tokens.issueSession(user, meta, trx);
        return { user, ...session };
      });
      await users.touchLastLogin(result.user.id);
      eventBus?.emit(EVENTS.USER_REGISTERED, { userId: result.user.id, role: result.user.role });
      return result;
    },

    async login(email, password, meta) {
      await consumeLimit(cache, {
        name: 'login-email',
        id: email,
        max: LOGIN_ATTEMPTS_PER_EMAIL_PER_MIN,
      });
      const user = await users.findByEmailWithPassword(email);
      const valid = await verifyPassword(password, user?.password_hash, rounds);
      if (!user || !valid || user.status === 'deleted') throw invalidCredentials();
      if (user.status !== 'active') {
        throw new ForbiddenError('This account is suspended', { code: 'ACCOUNT_SUSPENDED' });
      }
      delete user.password_hash;
      return startSession(user, meta);
    },

    refresh: (rawToken, meta) => tokens.rotate(rawToken, meta),

    logout: (rawToken) => tokens.revokeByRawToken(rawToken),

    async logoutAll(userId) {
      await withTransaction(db, async (trx) => {
        await tokens.revokeAllForUser(userId, trx);
        await users.bumpTokenVersion(userId, trx);
      });
    },

    async forgotPassword(email) {
      const user = await users.findByEmail(email);
      if (!user || user.status !== 'active') {
        await otp.issue(email, 'reset_password', { deliverable: false });
        return;
      }
      const code = await otp.issue(email, 'reset_password');
      await sendOtp(email, 'reset_password', code);
    },

    /** Sets a new password after OTP proof; every existing session is revoked (fixes D1). */
    async resetPassword({ email, code, newPassword }) {
      await otp.verify(email, 'reset_password', code);
      const user = await users.findByEmail(email);
      if (!user || user.status !== 'active') throw invalidOtp();
      const passwordHash = await hashPassword(newPassword, rounds);
      await withTransaction(db, async (trx) => {
        await users.setPassword(user.id, passwordHash, trx);
        if (!user.email_verified_at) {
          await users.updateColumns(user.id, { email_verified_at: new Date() }, trx);
        }
        await tokens.revokeAllForUser(user.id, trx);
      });
    },

    /** Changes the password of a signed-in user and starts a fresh session on this device. */
    async changePassword(userId, { currentPassword, newPassword }, meta) {
      const user = await users.findByIdWithPassword(userId);
      if (!user || !(await verifyPassword(currentPassword, user.password_hash, rounds))) {
        throw new BadRequestError('The current password is incorrect', {
          code: 'INVALID_PASSWORD',
        });
      }
      const passwordHash = await hashPassword(newPassword, rounds);
      return withTransaction(db, async (trx) => {
        await users.setPassword(userId, passwordHash, trx);
        await tokens.revokeAllForUser(userId, trx);
        const fresh = await users.findById(userId, trx);
        return tokens.issueSession(fresh, meta, trx);
      });
    },
  };
}
