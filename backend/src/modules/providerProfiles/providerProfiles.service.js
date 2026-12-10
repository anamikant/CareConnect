import { EVENTS } from '@careconnect/shared';
import { NotFoundError } from '../../core/errors/index.js';
import { defined, toJson } from '../../core/utils/rows.js';
import { withTransaction } from '../../db/withTransaction.js';
import { addressLine } from '../geo/index.js';
import { createProviderProfilesRepository } from './providerProfiles.repository.js';
import {
  missingProviderFields,
  slotDto,
  toProviderPublic,
  toProviderSelf,
} from './providerProfiles.serializer.js';

const ADDRESS_KEYS = ['addressLine1', 'addressLine2', 'city', 'state', 'postalCode', 'country'];
const CODE_KINDS = ['specializations', 'serviceTypes', 'languages'];

function toColumns(input) {
  return defined({
    date_of_birth: input.dateOfBirth,
    gender: input.gender,
    headline: input.headline,
    bio: input.bio,
    professional_background: input.professionalBackground,
    experience_years: input.experienceYears,
    work_history: toJson(input.workHistory),
    qualifications: toJson(input.qualifications),
    certifications: toJson(input.certifications),
    hourly_rate: input.hourlyRate,
    is_available: input.isAvailable,
    address_line1: input.addressLine1,
    address_line2: input.addressLine2,
    city: input.city,
    state: input.state,
    postal_code: input.postalCode,
    country: input.country,
    max_travel_km: input.maxTravelKm,
  });
}

/**
 * Provider profiles (plan §6.5). Saving replaces the child rows that were sent and upserts the
 * spatial location, all in one transaction; `providerProfile.updated` follows the commit.
 */
export function createProviderProfilesService({ db, files, geo, users, eventBus }) {
  const repo = createProviderProfilesRepository(db);

  async function children(profileIds, trx) {
    const codes = await repo.codesFor(profileIds, trx);
    const slots = await repo.slotsFor(profileIds, trx);
    for (const slot of slots) {
      const entry = codes.get(slot.provider_profile_id);
      entry.availability ??= [];
      entry.availability.push(slotDto(slot));
    }
    for (const entry of codes.values()) entry.availability ??= [];
    return codes;
  }

  async function withName(row, trx) {
    if (row && row.user_name === undefined) {
      const user = await users.findById(row.user_id, trx);
      row.user_name = user?.name ?? null;
    }
    return row;
  }

  async function refreshCompletion(profileId, trx) {
    const row = await repo.findById(profileId, trx);
    const kids = (await children([profileId], trx)).get(profileId);
    const complete = missingProviderFields(row, kids).length === 0;
    const completedAt = complete ? (row.completed_at ?? new Date()) : null;
    if (completedAt !== row.completed_at)
      await repo.update(profileId, { completed_at: completedAt }, trx);
  }

  async function selfView(row) {
    if (!row) return toProviderSelf(null);
    await withName(row);
    const kids = (await children([row.id])).get(row.id);
    return toProviderSelf(row, kids, { photoUrl: await files.signedUrl(row.photo_key) });
  }

  function changed(profileId, userId) {
    eventBus?.emit(EVENTS.PROVIDER_PROFILE_UPDATED, { profileId, userId });
  }

  return {
    repo,
    children,

    getRowByUserId: (userId, trx) => repo.findByUserId(userId, trx),
    getRowById: (id, trx) => repo.findById(id, trx),

    async getSelf(userId) {
      return selfView(await repo.findByUserId(userId));
    },

    async getAdminView(userId) {
      return selfView(await repo.findByUserId(userId));
    },

    /** Public view of one profile (no contact data), or null. */
    async getPublic(profileId) {
      const row = await repo.findById(profileId);
      if (!row) return null;
      await withName(row);
      const kids = (await children([row.id])).get(row.id);
      return toProviderPublic(row, kids, { photoUrl: await files.signedUrl(row.photo_key) });
    },

    async save(userId, input) {
      const profileId = await withTransaction(db, async (trx) => {
        const existing = await repo.findByUserId(userId, trx);
        const id = await repo.upsert(userId, toColumns(input), trx);
        for (const kind of CODE_KINDS) {
          if (input[kind] !== undefined) await repo.replaceCodes(kind, id, input[kind], trx);
        }
        const before = existing ? toProviderSelf(existing, {}) : {};
        const addressChanged = ADDRESS_KEYS.some(
          (key) => input[key] !== undefined && input[key] !== (before[key] ?? null),
        );
        if (input.latitude != null || addressChanged) {
          const merged = { ...before, ...input };
          const point = await geo.resolve(input, addressLine(merged));
          if (point) await repo.upsertLocation(id, point, trx);
          else await repo.deleteLocation(id, trx);
        }
        await refreshCompletion(id, trx);
        return id;
      });
      changed(profileId, userId);
      return selfView(await repo.findById(profileId));
    },

    async setAvailability(userId, slots) {
      const profileId = await withTransaction(db, async (trx) => {
        const id = await repo.upsert(userId, {}, trx);
        await repo.replaceSlots(id, slots, trx);
        await refreshCompletion(id, trx);
        return id;
      });
      changed(profileId, userId);
      return selfView(await repo.findById(profileId));
    },

    async setPhoto(userId, key) {
      const result = await withTransaction(db, async (trx) => {
        const existing = await repo.findRawByUserIdForUpdate(userId, trx);
        const id = await repo.upsert(userId, { photo_key: key }, trx);
        return { previousKey: existing?.photo_key ?? null, id };
      });
      changed(result.id, userId);
      return { previousKey: result.previousKey };
    },

    /** Written by the verification module inside its decision transaction (plan T2.3). */
    async setVerification(userId, { status, expiresAt }, trx) {
      const id = await repo.upsert(
        userId,
        defined({ verification_status: status, verification_expires_at: expiresAt }),
        trx,
      );
      return id;
    },

    /**
     * Public views for many rows at once (discovery): names and child lists in two queries, no
     * N+1. Each view carries `photoKey` so callers sign URLs after reading from a cache (A17).
     */
    async publicViews(rows) {
      if (!rows.length) return [];
      const [kids, people] = await Promise.all([
        children(rows.map((row) => row.id)),
        users.findManyByIds(rows.map((row) => row.user_id)),
      ]);
      return rows.map((row) => ({
        ...toProviderPublic(
          { ...row, user_name: people.get(row.user_id)?.name ?? null },
          kids.get(row.id),
        ),
        photoKey: row.photo_key,
      }));
    },

    expireVerifications: (limit, now = new Date()) => repo.expireVerifications(limit, now),

    /**
     * Account deletion (plan A19): clears personal data, hides the profile from search and drops
     * the exact location. Ratings stay. Returns the photo key so the caller deletes the file.
     */
    async anonymize(userId, trx) {
      const row = await repo.findRawByUserIdForUpdate(userId, trx);
      if (!row) return { photoKey: null };
      await repo.update(
        row.id,
        {
          date_of_birth: null,
          gender: null,
          headline: null,
          bio: null,
          professional_background: null,
          work_history: null,
          qualifications: null,
          certifications: null,
          address_line1: null,
          address_line2: null,
          postal_code: null,
          photo_key: null,
          is_available: false,
        },
        trx,
      );
      await repo.deleteLocation(row.id, trx);
      return { photoKey: row.photo_key };
    },

    /** `rating_sum += sum, rating_count += count` (plan §6.10). */
    async applyRatingDelta(profileId, delta, trx) {
      const [result] = await repo.applyRatingDelta(profileId, delta, trx);
      if (!result.affectedRows) throw new NotFoundError('Provider profile not found');
    },
  };
}
