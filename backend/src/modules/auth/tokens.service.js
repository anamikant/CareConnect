import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../../core/errors/index.js';
import { randomToken, sha256, uuid } from '../../core/utils/crypto.js';
import { addDays } from '../../core/utils/time.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createRefreshTokensRepository } from './refreshTokens.repository.js';

/**
 * Session tokens (plan A5, §8.1):
 * - access JWT (HS256, 15 minutes) with claims `{ sub, role, perms?, tv }`;
 * - opaque refresh token (32 random bytes, 7 days), stored as SHA-256, rotated on every use;
 *   presenting an already-rotated token revokes every session of the user;
 * - registration JWT (15 minutes) proving an email was verified by OTP.
 */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REGISTRATION_TOKEN_TTL_SECONDS = 15 * 60;

const ACCESS_AUDIENCE = 'cc:access';
const REGISTRATION_AUDIENCE = 'cc:register';

const unauthorized = (code, message = 'Your session has expired, please sign in again') =>
  new UnauthorizedError(message, { code });

export function createTokensService({ db, env, users, loadPermissions = async () => [] }) {
  const repo = createRefreshTokensRepository(db);
  const { jwtAccessSecret, registrationTokenSecret, refreshTokenTtlDays } = env.auth;

  async function signAccess(user) {
    const claims = { role: user.role, tv: user.token_version };
    if (user.role === 'admin') claims.perms = await loadPermissions(user.id);
    return jwt.sign(claims, jwtAccessSecret, {
      algorithm: 'HS256',
      subject: String(user.id),
      audience: ACCESS_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
  }

  async function insertRefresh(userId, familyId, meta, trx) {
    const raw = randomToken(32);
    await repo.insert(
      {
        user_id: userId,
        token_hash: sha256(raw),
        family_id: familyId,
        expires_at: addDays(new Date(), refreshTokenTtlDays),
        user_agent: meta?.userAgent ? String(meta.userAgent).slice(0, 255) : null,
        ip: meta?.ip ? String(meta.ip).slice(0, 45) : null,
      },
      trx,
    );
    return raw;
  }

  return {
    repo,

    /** @returns {{ sub: number, role: string, perms: string[], tv: number }} */
    verifyAccess(token) {
      try {
        const claims = jwt.verify(token, jwtAccessSecret, {
          algorithms: ['HS256'],
          audience: ACCESS_AUDIENCE,
        });
        return { ...claims, sub: Number(claims.sub), perms: claims.perms ?? [] };
      } catch (err) {
        throw unauthorized(err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID');
      }
    },

    /** New session (new refresh-token family) for a signed-in user. */
    async issueSession(user, meta, trx) {
      const refreshToken = await insertRefresh(user.id, uuid(), meta, trx);
      return { accessToken: await signAccess(user), refreshToken };
    },

    /**
     * Rotates a refresh token. Reuse of a rotated token revokes all of the user's sessions and
     * bumps their token version (logged out everywhere).
     */
    async rotate(rawToken, meta) {
      if (!rawToken || typeof rawToken !== 'string') throw unauthorized('REFRESH_MISSING');
      const outcome = await withTransaction(db, async (trx) => {
        const row = await repo.findByHashForUpdate(sha256(rawToken), trx);
        if (!row) return { error: 'REFRESH_INVALID' };
        if (row.revoked_at) {
          await repo.revokeAllForUser(row.user_id, trx);
          await users.bumpTokenVersion(row.user_id, trx);
          return { error: 'REFRESH_REUSED' };
        }
        if (row.expires_at <= new Date()) return { error: 'REFRESH_EXPIRED' };
        const user = await users.findById(row.user_id, trx);
        if (!user || user.status !== 'active') {
          await repo.revokeFamily(row.family_id, trx);
          return { error: 'ACCOUNT_INACTIVE' };
        }
        const refreshToken = await insertRefresh(user.id, row.family_id, meta, trx);
        await repo.markRotated(row.id, sha256(refreshToken), trx);
        return { user, refreshToken };
      });
      if (outcome.error) throw unauthorized(outcome.error);
      return {
        user: outcome.user,
        accessToken: await signAccess(outcome.user),
        refreshToken: outcome.refreshToken,
      };
    },

    /** Revokes the family of the given refresh token (logout on this device). */
    async revokeByRawToken(rawToken) {
      if (!rawToken || typeof rawToken !== 'string') return;
      const row = await repo.findByHash(sha256(rawToken));
      if (row) await repo.revokeFamily(row.family_id);
    },

    revokeAllForUser: (userId, trx) => repo.revokeAllForUser(userId, trx),

    signRegistrationToken(email, purpose = 'register') {
      return jwt.sign({ purpose }, registrationTokenSecret, {
        algorithm: 'HS256',
        subject: email,
        audience: REGISTRATION_AUDIENCE,
        expiresIn: REGISTRATION_TOKEN_TTL_SECONDS,
      });
    },

    /** @returns {{ email: string, purpose: string }} */
    verifyRegistrationToken(token) {
      try {
        const claims = jwt.verify(token, registrationTokenSecret, {
          algorithms: ['HS256'],
          audience: REGISTRATION_AUDIENCE,
        });
        return { email: claims.sub, purpose: claims.purpose };
      } catch {
        throw new UnauthorizedError('The registration link has expired, start again', {
          code: 'REGISTRATION_TOKEN_INVALID',
        });
      }
    },
  };
}
