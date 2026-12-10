import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `reviews` (plan §6.10). */
export function createReviewsRepository(db) {
  const q = (trx) => (trx ?? db)('reviews');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },
    findById: (id, trx) => q(trx).where({ id }).first(),
    findByBooking: (bookingId) => q().where({ booking_id: bookingId }).first(),

    async list({ where, cursor, limit }) {
      const rows = await applyKeyset(q().where(where), { cursor, limit });
      return toKeysetPage(rows, limit);
    },

    /** Conditional visibility change; resolves to the rows changed. */
    setStatus: (id, from, columns, trx) => q(trx).where({ id, status: from }).update(columns),
  };
}
