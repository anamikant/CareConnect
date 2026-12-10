/** All SQL for `notifications` (plan §6.11). The feed pages by id (index `(user_id, id)`). */
export function createNotificationsRepository(db) {
  const q = (trx) => (trx ?? db)('notifications');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return q(trx).where({ id }).first();
    },

    /** Newest first; `beforeId` continues a page. Fetches `limit + 1` to detect more. */
    list({ userId, beforeId, limit, unreadOnly }) {
      const query = q().where({ user_id: userId });
      if (beforeId) query.where('id', '<', beforeId);
      if (unreadOnly) query.whereNull('read_at');
      return query.orderBy('id', 'desc').limit(limit + 1);
    },

    /** Missed items after `afterId`, oldest first (SSE `Last-Event-ID` catch-up). */
    since: (userId, afterId, limit) =>
      q().where({ user_id: userId }).where('id', '>', afterId).orderBy('id', 'asc').limit(limit),

    unreadCount: (userId) =>
      q()
        .where({ user_id: userId })
        .whereNull('read_at')
        .count({ n: '*' })
        .first()
        .then((row) => Number(row.n)),

    markRead: (userId, id, now) =>
      q().where({ id, user_id: userId }).whereNull('read_at').update({ read_at: now }),

    markAllRead: (userId, now) =>
      q().where({ user_id: userId }).whereNull('read_at').update({ read_at: now }),

    exists: (userId, id) => q().where({ id, user_id: userId }).first('id'),

    purgeOlderThan: (cutoff, limit) => q().where('created_at', '<', cutoff).limit(limit).del(),
  };
}
