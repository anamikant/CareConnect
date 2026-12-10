import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `care_requests` (plan §6.7, A11). */
export function createCareRequestsRepository(db) {
  const q = (trx) => (trx ?? db)('care_requests');
  const now = () => db.raw('UTC_TIMESTAMP(3)');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },

    findById: (id, trx) => q(trx).where({ id }).first(),

    /** Overdue pending requests for one pair become `expired` (so they never block a new one). */
    async expireOverdueForPair(seekerId, providerId, trx) {
      const rows = await q(trx)
        .select('id')
        .where({ pending_pair_key: `${seekerId}:${providerId}` })
        .where('expires_at', '<=', now())
        .forUpdate();
      if (!rows.length) return [];
      const ids = rows.map((row) => row.id);
      await q(trx).whereIn('id', ids).where({ status: 'pending' }).update({ status: 'expired' });
      return ids;
    },

    /** Locking count of the seeker's live pending requests (cap, plan §6.7). */
    countOpenForSeeker: (seekerId, trx) =>
      q(trx)
        .where({ seeker_id: seekerId, status: 'pending' })
        .where('expires_at', '>', now())
        .forUpdate()
        .count({ n: '*' })
        .first()
        .then((row) => Number(row.n)),

    async listFor({ column, userId, status, cursor, limit }) {
      const query = q().where(column, userId);
      if (status) query.where({ status });
      return toKeysetPage(await applyKeyset(query, { cursor, limit }), limit);
    },

    /**
     * Conditional status change from `pending` (plan A11). `live` also requires
     * `expires_at > UTC_TIMESTAMP(3)`, so an overdue row can never be accepted, even before the
     * expiry job has run. Resolves to the number of rows changed.
     */
    respond({ id, partyColumn, partyId, to, live = true, columns = {} }, trx) {
      const query = q(trx).where({ id, status: 'pending', [partyColumn]: partyId });
      if (live) query.where('expires_at', '>', now());
      return query.update({ status: to, responded_at: now(), ...columns });
    },

    setBooking: (id, bookingId, trx) => q(trx).where({ id }).update({ booking_id: bookingId }),

    /** A batch of overdue pending requests, locked for the expiry job. */
    overdue: (limit, trx) =>
      q(trx)
        .select('id', 'seeker_id', 'provider_id')
        .where({ status: 'pending' })
        .where('expires_at', '<=', now())
        .orderBy('expires_at')
        .limit(limit)
        .forUpdate(),

    markExpired: (ids, trx) =>
      q(trx).whereIn('id', ids).where({ status: 'pending' }).update({ status: 'expired' }),

    /** Purge (plan §6.14): expired requests 30 days after they expired. */
    purgeExpired: (cutoff, limit) =>
      q().where({ status: 'expired' }).where('expires_at', '<', cutoff).limit(limit).del(),
  };
}
