import { EVENTS } from '@careconnect/shared';
import { defined, toJson } from '../../core/utils/rows.js';
import { withTransaction } from '../../db/withTransaction.js';
import { addressLine } from '../geo/index.js';
import { createSeekerProfilesRepository } from './seekerProfiles.repository.js';
import { missingSeekerFields, toSeekerSelf, toSeekerSummary } from './seekerProfiles.serializer.js';

const ADDRESS_KEYS = ['addressLine1', 'addressLine2', 'city', 'state', 'postalCode', 'country'];

function toColumns(input) {
  return defined({
    date_of_birth: input.dateOfBirth,
    gender: input.gender,
    occupation: input.occupation,
    address_line1: input.addressLine1,
    address_line2: input.addressLine2,
    city: input.city,
    state: input.state,
    postal_code: input.postalCode,
    country: input.country,
    care_level: input.careLevel,
    current_situation: input.currentSituation,
    needs_description: input.needsDescription,
    assistance_types: toJson(input.assistanceTypes),
    support_requirements: toJson(input.supportRequirements),
    emergency_contact_name: input.emergencyContact?.name,
    emergency_contact_relation: input.emergencyContact?.relation,
    emergency_contact_phone: input.emergencyContact?.phone,
  });
}

/** Seeker profiles (plan §6.4): one per user, saved as an upsert, location checked or geocoded. */
export function createSeekerProfilesService({ db, files, geo, eventBus }) {
  const repo = createSeekerProfilesRepository(db);

  async function view(row) {
    return toSeekerSelf(row, { photoUrl: await files.signedUrl(row?.photo_key) });
  }

  return {
    repo,
    getRow: (userId, trx) => repo.findByUserId(userId, trx),
    getMany: (userIds) => repo.findManyByUserIds(userIds),

    async getSelf(userId) {
      return view(await repo.findByUserId(userId));
    },

    async save(userId, input) {
      const row = await withTransaction(db, async (trx) => {
        const existing = await repo.findByUserIdForUpdate(userId, trx);
        const columns = toColumns(input);
        const before = existing ? toSeekerSelf(existing) : {};
        const addressChanged = ADDRESS_KEYS.some(
          (key) => input[key] !== undefined && input[key] !== (before[key] ?? null),
        );
        if (input.latitude != null || addressChanged) {
          const merged = { ...before, ...input };
          const point = await geo.resolve(input, addressLine(merged));
          columns.latitude = point?.lat ?? null;
          columns.longitude = point?.lng ?? null;
        }
        const saved = await repo.upsert(userId, columns, trx);
        const complete = missingSeekerFields(saved).length === 0;
        const completedAt = complete ? (saved.completed_at ?? new Date()) : null;
        if (completedAt !== saved.completed_at) {
          await repo.update(userId, { completed_at: completedAt }, trx);
          saved.completed_at = completedAt;
        }
        return saved;
      });
      eventBus?.emit(EVENTS.SEEKER_PROFILE_UPDATED, { userId });
      return view(row);
    },

    /** Stores a new photo key; returns the previous key so the caller can delete it. */
    async setPhoto(userId, key) {
      return withTransaction(db, async (trx) => {
        const existing = await repo.findByUserIdForUpdate(userId, trx);
        await repo.upsert(userId, { photo_key: key }, trx);
        return { previousKey: existing?.photo_key ?? null };
      });
    },

    /** Denormalised verification status (written by the verification module, plan §6.4). */
    async setVerificationStatus(userId, status, trx) {
      await repo.upsert(userId, { verification_status: status }, trx);
    },

    /** Account deletion (plan A19): clears personal data; returns the photo key to delete. */
    async anonymize(userId, trx) {
      const row = await repo.findByUserIdForUpdate(userId, trx);
      if (!row) return { photoKey: null };
      await repo.update(
        userId,
        {
          date_of_birth: null,
          gender: null,
          occupation: null,
          address_line1: null,
          address_line2: null,
          postal_code: null,
          latitude: null,
          longitude: null,
          current_situation: null,
          needs_description: null,
          emergency_contact_name: null,
          emergency_contact_relation: null,
          emergency_contact_phone: null,
          photo_key: null,
        },
        trx,
      );
      return { photoKey: row.photo_key };
    },

    summary: toSeekerSummary,
    view,
  };
}
