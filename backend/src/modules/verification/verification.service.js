import { EVENTS, VERIFICATION_CONSENT } from '@careconnect/shared';
import { ConflictError, NotFoundError } from '../../core/errors/index.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createVerificationRepository } from './verification.repository.js';
import { toOwnDto, toQueueDto, toReviewDto } from './verification.serializer.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const APPROVAL_VALID_DAYS = 365;
const FILE_COLUMNS = { document: 'document_key', livePhoto: 'live_photo_key' };
const isDuplicate = (err) => err?.code === 'ER_DUP_ENTRY';

/**
 * Identity verification (plan §6.6, A10). Submissions are reviewed by an admin; the face match is
 * advisory only and never decides. Documents are opened through audited 5-minute signed URLs and
 * deleted after the retention period.
 */
export function createVerificationService(deps) {
  const { db, env, logger, eventBus, mailer, face, users, files, audit } = deps;
  const { seekerProfiles, providerProfiles } = deps;
  const repo = createVerificationRepository(db);
  const retentionDays = env.rules.verificationFileRetentionDays;

  const profileService = (role) => (role === 'provider' ? providerProfiles : seekerProfiles);

  function setProfileStatus(userId, role, status, trx, expiresAt) {
    if (role === 'provider') {
      return providerProfiles.setVerification(userId, { status, expiresAt }, trx);
    }
    return seekerProfiles.setVerificationStatus(userId, status, trx);
  }

  async function getPending(id, trx) {
    const row = await repo.findById(id, trx);
    if (!row) throw new NotFoundError('Verification not found');
    return row;
  }

  /** Advisory face comparison; any failure is recorded and never affects the submission. */
  async function runFaceMatch(id) {
    if (!face?.enabled) return;
    const row = await repo.findById(id);
    const columns = { face_match_provider: face.driver, face_match_checked_at: new Date() };
    try {
      if (!/\.(jpe?g|png)$/i.test(row.document_key ?? '')) {
        throw new Error('The document is not a JPEG or PNG image');
      }
      const [documentFile, photoFile] = await Promise.all([
        files.read(row.document_key),
        files.read(row.live_photo_key),
      ]);
      if (!documentFile || !photoFile) throw new Error('The stored files are missing');
      const { similarity } = await face.compare(photoFile, documentFile);
      columns.face_match_similarity = similarity;
    } catch (err) {
      logger?.warn({ err, verificationId: id }, 'face match failed');
      columns.face_match_error = String(err?.message ?? 'Face match failed').slice(0, 255);
    }
    await repo.update(id, columns);
  }

  return {
    runFaceMatch,

    async getMine(user) {
      const [profile, latest] = await Promise.all([
        profileService(user.role).getSelf(user.id),
        repo.latestForUser(user.id),
      ]);
      const status = profile.verificationStatus ?? 'unsubmitted';
      return {
        status,
        expiresAt: profile.verificationExpiresAt ?? null,
        latest: toOwnDto(latest),
        canSubmit: profile.isComplete && status !== 'pending' && status !== 'approved',
        profileComplete: profile.isComplete,
        consent: VERIFICATION_CONSENT,
        retentionDays,
      };
    },

    /**
     * @param {{ id: number, role: 'seeker' | 'provider' }} user
     * @param {object} input Validated `verificationSubmitSchema` output.
     * @param {{ document: object, livePhoto: object }} uploads From the upload middleware.
     * @param {{ ip?: string }} request
     */
    async submit(user, input, uploads, request) {
      const profile = await profileService(user.role).getSelf(user.id);
      if (!profile.isComplete) {
        throw new ConflictError('Complete your profile before verifying your identity', {
          code: 'PROFILE_INCOMPLETE',
        });
      }
      if (profile.verificationStatus === 'approved') {
        throw new ConflictError('Your identity is already verified', { code: 'ALREADY_VERIFIED' });
      }

      const keys = [];
      try {
        keys.push(await files.store('verification', user.id, uploads.document));
        keys.push(await files.store('verification', user.id, uploads.livePhoto));
        const id = await withTransaction(db, async (trx) => {
          const newId = await repo.insert(
            {
              user_id: user.id,
              role: user.role,
              document_type: input.documentType,
              masked_aadhaar: input.maskedAadhaar ?? null,
              document_key: keys[0],
              live_photo_key: keys[1],
              consent_version: input.consentVersion,
              consent_accepted_at: new Date(),
              consent_ip: request?.ip ? String(request.ip).slice(0, 45) : null,
            },
            trx,
          );
          await setProfileStatus(user.id, user.role, 'pending', trx);
          return newId;
        });
        eventBus?.emit(EVENTS.VERIFICATION_SUBMITTED, {
          verificationId: id,
          userId: user.id,
          role: user.role,
        });
        return { id, row: await repo.findById(id) };
      } catch (err) {
        await Promise.all(keys.map((key) => files.remove(key)));
        if (isDuplicate(err)) {
          throw new ConflictError('You already have a verification waiting for review', {
            code: 'VERIFICATION_PENDING',
          });
        }
        throw err;
      }
    },

    async list({ status, cursor, limit }) {
      const page = await repo.list({ status, cursor, limit });
      const people = await users.findManyByIds(page.items.map((row) => row.user_id));
      return {
        items: page.items.map((row) => toQueueDto(row, people.get(row.user_id))),
        nextCursor: page.nextCursor,
      };
    },

    async getForReview(id) {
      const row = await getPending(id);
      const [user, profile, total] = await Promise.all([
        users.findById(row.user_id),
        row.role === 'provider'
          ? providerProfiles.getAdminView(row.user_id)
          : seekerProfiles.getSelf(row.user_id),
        repo.countForUser(row.user_id),
      ]);
      return toReviewDto(row, { user, profile, previousSubmissions: total - 1 });
    },

    /** Audited before the URL is handed out (plan §8.3). */
    async fileUrl(actor, id, kind, request) {
      const row = await getPending(id);
      const key = row[FILE_COLUMNS[kind]];
      if (!key) {
        throw new NotFoundError('The files were deleted after the retention period', {
          code: 'FILES_PURGED',
        });
      }
      await audit.record({
        actor,
        action: 'verification.document.viewed',
        targetType: 'verification',
        targetId: id,
        request,
        meta: { kind },
      });
      return { url: await files.signedUrl(key), expiresInSeconds: 300 };
    },

    async decide(actor, id, { decision, reason }, request) {
      const now = new Date();
      const row = await withTransaction(db, async (trx) => {
        const current = await getPending(id, trx);
        const changed = await repo.decide(
          id,
          {
            status: decision,
            reviewed_by: actor.id,
            reviewed_at: now,
            decision_reason: reason,
            files_purge_after: new Date(now.getTime() + retentionDays * DAY_MS),
          },
          trx,
        );
        if (!changed) {
          throw new ConflictError('This verification was already decided', {
            code: 'ALREADY_DECIDED',
          });
        }
        const expiresAt =
          decision === 'approved' ? new Date(now.getTime() + APPROVAL_VALID_DAYS * DAY_MS) : null;
        await setProfileStatus(current.user_id, current.role, decision, trx, expiresAt);
        await audit.record(
          {
            actor,
            action: 'verification.decided',
            targetType: 'verification',
            targetId: id,
            request,
            meta: { decision, userId: current.user_id },
          },
          trx,
        );
        return current;
      });

      eventBus?.emit(EVENTS.VERIFICATION_DECIDED, {
        verificationId: id,
        userId: row.user_id,
        role: row.role,
        decision,
      });
      const user = await users.findById(row.user_id);
      if (user) {
        mailer
          .send({
            to: user.email,
            template: 'verification-decision',
            data: { name: user.name, decision, reason },
          })
          .catch((err) => logger?.warn({ err }, 'could not send the verification decision email'));
      }
      return { id, status: decision, reviewedAt: now };
    },

    /** Retention (plan §8.4): deletes due files and clears their keys; returns rows handled. */
    async purgeFiles(limit, now = new Date()) {
      const rows = await repo.dueForPurge(limit, now);
      for (const row of rows) {
        await Promise.all([files.remove(row.document_key), files.remove(row.live_photo_key)]);
        await repo.markPurged(row.id, now);
      }
      return rows.length;
    },
  };
}
