import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `reports` (plan §6.12). */
export function createReportsRepository(db) {
  const q = (trx) => (trx ?? db)('reports');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },
    findById: (id, trx) => q(trx).where({ id }).first(),
    findByIdForUpdate: (id, trx) => q(trx).where({ id }).forUpdate().first(),

    /** An unhandled report by the same member about the same person and booking. */
    findOpenDuplicate({ reporterId, targetUserId, bookingId }) {
      return q()
        .where({ reporter_id: reporterId, target_user_id: targetUserId })
        .whereIn('status', ['open', 'reviewing'])
        .where((builder) =>
          bookingId ? builder.where('booking_id', bookingId) : builder.whereNull('booking_id'),
        )
        .first();
    },

    async list({ status, cursor, limit }) {
      const query = q();
      if (status) query.where({ status });
      const rows = await applyKeyset(query, { cursor, limit });
      return toKeysetPage(rows, limit);
    },

    update: (id, columns, trx) => q(trx).where({ id }).update(columns),
  };
}
