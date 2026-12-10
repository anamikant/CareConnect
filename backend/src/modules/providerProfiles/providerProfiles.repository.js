import { pointWkt } from '../../db/spatial.js';

const CODE_TABLES = {
  specializations: 'provider_specializations',
  serviceTypes: 'provider_service_types',
  languages: 'provider_languages',
};

/**
 * All SQL for the provider profile tables (plan §6.5). Coordinates are read with
 * `ST_Latitude/ST_Longitude` from the SRID 4326 point.
 */
export function createProviderProfilesRepository(db) {
  const q = (trx) => (trx ?? db)('provider_profiles');

  function withLocation(trx) {
    return (trx ?? db)('provider_profiles as pp')
      .leftJoin('provider_locations as pl', 'pl.provider_profile_id', 'pp.id')
      .select('pp.*')
      .select(
        db.raw('ST_Latitude(pl.location) AS latitude, ST_Longitude(pl.location) AS longitude'),
      );
  }

  return {
    findByUserId(userId, trx) {
      return withLocation(trx).where('pp.user_id', userId).first();
    },

    findById(id, trx) {
      return withLocation(trx).where('pp.id', id).first();
    },

    findRawByUserIdForUpdate(userId, trx) {
      return q(trx).where({ user_id: userId }).forUpdate().first();
    },

    async upsert(userId, columns, trx) {
      await q(trx)
        .insert({ user_id: userId, ...columns })
        .onConflict('user_id')
        .merge(Object.keys(columns).length ? Object.keys(columns) : ['user_id']);
      const row = await q(trx).select('id').where({ user_id: userId }).first();
      return row.id;
    },

    /** Approved verifications past their expiry become `expired` (batch of `limit`). */
    expireVerifications(limit, now) {
      return q()
        .where('verification_status', 'approved')
        .where('verification_expires_at', '<=', now)
        .limit(limit)
        .update({ verification_status: 'expired' });
    },

    update(id, columns, trx) {
      return q(trx).where({ id }).update(columns);
    },

    async replaceCodes(kind, profileId, codes, trx) {
      const table = CODE_TABLES[kind];
      await (trx ?? db)(table).where({ provider_profile_id: profileId }).del();
      if (codes.length) {
        await (trx ?? db)(table).insert(
          codes.map((code) => ({ provider_profile_id: profileId, code })),
        );
      }
    },

    /** `{ specializations: [], serviceTypes: [], languages: [] }` for each profile id. */
    async codesFor(profileIds, trx) {
      const result = new Map(
        profileIds.map((id) => [id, { specializations: [], serviceTypes: [], languages: [] }]),
      );
      if (!profileIds.length) return result;
      for (const [kind, table] of Object.entries(CODE_TABLES)) {
        const rows = await (trx ?? db)(table)
          .select('provider_profile_id', 'code')
          .whereIn('provider_profile_id', profileIds)
          .orderBy('code');
        for (const row of rows) result.get(row.provider_profile_id)?.[kind].push(row.code);
      }
      return result;
    },

    async replaceSlots(profileId, slots, trx) {
      const t = (trx ?? db)('provider_availability_slots');
      await t.clone().where({ provider_profile_id: profileId }).del();
      if (slots.length) {
        await (trx ?? db)('provider_availability_slots').insert(
          slots.map((slot) => ({
            provider_profile_id: profileId,
            day_of_week: slot.dayOfWeek,
            start_time: slot.startTime,
            end_time: slot.endTime,
          })),
        );
      }
    },

    slotsFor(profileIds, trx) {
      if (!profileIds.length) return Promise.resolve([]);
      return (trx ?? db)('provider_availability_slots')
        .select('provider_profile_id', 'day_of_week', 'start_time', 'end_time')
        .whereIn('provider_profile_id', profileIds)
        .orderBy(['day_of_week', 'start_time']);
    },

    upsertLocation(profileId, point, trx) {
      return (trx ?? db).raw(
        "INSERT INTO provider_locations (provider_profile_id, location) VALUES (?, ST_GeomFromText(?, 4326, 'axis-order=long-lat')) AS incoming ON DUPLICATE KEY UPDATE location = incoming.location",
        [profileId, pointWkt(point)],
      );
    },

    deleteLocation(profileId, trx) {
      return (trx ?? db)('provider_locations').where({ provider_profile_id: profileId }).del();
    },

    /** Atomic rating counters (plan §6.10). `delta` is `{ sum, count }`, possibly negative. */
    applyRatingDelta(profileId, { sum, count }, trx) {
      return (trx ?? db).raw(
        'UPDATE provider_profiles SET rating_sum = rating_sum + ?, rating_count = rating_count + ? WHERE id = ?',
        [sum, count, profileId],
      );
    },
  };
}
