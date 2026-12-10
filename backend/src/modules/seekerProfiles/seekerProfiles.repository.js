/** All SQL for `seeker_profiles` (plan §6.4). */
export function createSeekerProfilesRepository(db) {
  const q = (trx) => (trx ?? db)('seeker_profiles');

  return {
    findByUserId(userId, trx) {
      return q(trx).where({ user_id: userId }).first();
    },

    findByUserIdForUpdate(userId, trx) {
      return q(trx).where({ user_id: userId }).forUpdate().first();
    },

    async upsert(userId, columns, trx) {
      await q(trx)
        .insert({ user_id: userId, ...columns })
        .onConflict('user_id')
        .merge(Object.keys(columns).length ? Object.keys(columns) : ['user_id']);
      return q(trx).where({ user_id: userId }).first();
    },

    update(userId, columns, trx) {
      return q(trx).where({ user_id: userId }).update(columns);
    },

    findManyByUserIds(userIds, trx) {
      if (!userIds.length) return Promise.resolve([]);
      return q(trx).whereIn('user_id', userIds);
    },
  };
}
