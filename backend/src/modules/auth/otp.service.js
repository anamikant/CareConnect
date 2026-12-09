import { BadRequestError, TooManyRequestsError } from '../../core/errors/index.js';
import { generateOtp, hmacSha256, randomToken, safeEqual } from '../../core/utils/crypto.js';
import { addMinutes } from '../../core/utils/time.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createOtpRepository } from './otp.repository.js';

/**
 * One-time codes (plan §8.1): 6 digits from a CSPRNG, stored only as an HMAC with OTP_PEPPER,
 * valid 10 minutes, 5 attempts, 60-second resend cooldown, at most 5 sends per hour per email.
 */
export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_MAX_SENDS_PER_HOUR = 5;

const HOUR_MS = 60 * 60 * 1000;

export const invalidOtp = () =>
  new BadRequestError('The code is invalid or has expired. Request a new code.', {
    code: 'OTP_INVALID',
  });

export function createOtpService({ db, env }) {
  const repo = createOtpRepository(db);
  const hashCode = (email, purpose, code) =>
    hmacSha256(env.auth.otpPepper, `${purpose}:${email}:${code}`);

  return {
    repo,

    /**
     * Creates a fresh code for (email, purpose) and returns it. With `deliverable: false` the
     * stored code is random and never revealed: the caller gets the same cooldown and limits
     * without anyone receiving a usable code (keeps responses identical for unknown emails).
     * @returns {Promise<string>} The plain code (send it, never log it).
     */
    async issue(email, purpose, { deliverable = true } = {}) {
      return withTransaction(db, async (trx) => {
        const now = new Date();
        const row = await repo.findForUpdate(email, purpose, trx);
        if (row && now - row.last_sent_at < OTP_COOLDOWN_SECONDS * 1000) {
          const retryAfter = Math.ceil(
            (OTP_COOLDOWN_SECONDS * 1000 - (now - row.last_sent_at)) / 1000,
          );
          throw new TooManyRequestsError('Please wait before requesting another code', {
            code: 'OTP_COOLDOWN',
            details: { retryAfterSeconds: retryAfter },
          });
        }
        const inWindow = row && now - row.last_sent_at < HOUR_MS;
        const sendCount = inWindow ? row.send_count + 1 : 1;
        if (sendCount > OTP_MAX_SENDS_PER_HOUR) {
          throw new TooManyRequestsError('Too many codes requested. Try again later.', {
            code: 'OTP_SEND_LIMIT',
          });
        }
        const code = generateOtp(6);
        const stored = deliverable ? code : `x${randomToken(16)}`;
        await repo.upsert(
          {
            email,
            purpose,
            code_hash: hashCode(email, purpose, stored),
            attempts: 0,
            send_count: sendCount,
            last_sent_at: now,
            expires_at: addMinutes(now, OTP_TTL_MINUTES),
            consumed_at: null,
          },
          trx,
        );
        return code;
      });
    },

    /**
     * Checks and consumes a code. A wrong code counts an attempt (committed even though the call
     * fails); after 5 wrong attempts the code is locked until a new one is issued.
     * @throws {BadRequestError} `OTP_INVALID` for every failure, so nothing is revealed.
     */
    async verify(email, purpose, code) {
      const ok = await withTransaction(db, async (trx) => {
        const row = await repo.findForUpdate(email, purpose, trx);
        if (!row || row.consumed_at || row.expires_at <= new Date()) return false;
        if (row.attempts >= OTP_MAX_ATTEMPTS) return false;
        if (!safeEqual(row.code_hash, hashCode(email, purpose, code))) {
          await repo.incrementAttempts(row.id, trx);
          return false;
        }
        await repo.consume(row.id, trx);
        return true;
      });
      if (!ok) throw invalidOtp();
    },
  };
}
