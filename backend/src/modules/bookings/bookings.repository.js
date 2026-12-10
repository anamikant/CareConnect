import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `bookings`, `booking_change_proposals` and `booking_events` (plan §6.8). */
export function createBookingsRepository(db) {
  const bookings = (trx) => (trx ?? db)('bookings');
  const proposals = (trx) => (trx ?? db)('booking_change_proposals');
  const events = (trx) => (trx ?? db)('booking_events');

  return {
    async insert(row, trx) {
      const [id] = await bookings(trx).insert(row);
      // CC-{year}-{000123}, from the auto-increment id, inside the same transaction.
      await bookings(trx)
        .where({ id })
        .update({
          booking_number: db.raw("CONCAT('CC-', YEAR(UTC_DATE()), '-', LPAD(id, 6, '0'))"),
        });
      return id;
    },

    findById: (id, trx) => bookings(trx).where({ id }).first(),
    findByIdForUpdate: (id, trx) => bookings(trx).where({ id }).forUpdate().first(),

    /** Admin oversight: every booking, optionally by status (uses bookings_status_idx). */
    async listAll({ status, cursor, limit }) {
      const query = bookings();
      if (status) query.where({ status });
      return toKeysetPage(await applyKeyset(query, { cursor, limit }), limit);
    },

    async listForParty({ userId, role, status, cursor, limit }) {
      const query = bookings().where(role === 'provider' ? 'provider_id' : 'seeker_id', userId);
      if (status) query.where({ status });
      return toKeysetPage(await applyKeyset(query, { cursor, limit }), limit);
    },

    /**
     * The one conditional statement behind every transition (plan §6.9). Resolves to the number
     * of rows changed: 0 means wrong state, wrong party, too early or a concurrent change.
     */
    transition(
      { id, from, to, version, partyColumn, partyId, startDateReached, columns = {} },
      trx,
    ) {
      const query = bookings(trx).where({ id, status: from, version, [partyColumn]: partyId });
      if (startDateReached) query.whereRaw('start_date <= UTC_DATE()');
      return query.update({ status: to, version: db.raw('version + 1'), ...columns });
    },

    /** Version-checked update of other columns (terms, requirements, payment). */
    updateVersioned(id, version, columns, trx) {
      return bookings(trx)
        .where({ id, version })
        .update({ ...columns, version: db.raw('version + 1') });
    },

    insertEvent: (row, trx) => events(trx).insert(row),
    listEvents: (bookingId) => events().where({ booking_id: bookingId }).orderBy('id', 'asc'),

    async insertProposal(row, trx) {
      const [id] = await proposals(trx).insert(row);
      return id;
    },
    findProposal: (bookingId, id, trx) =>
      proposals(trx).where({ id, booking_id: bookingId }).first(),
    openProposal: (bookingId) =>
      proposals()
        .where({ booking_id: bookingId, status: 'open' })
        .where('expires_at', '>', new Date())
        .first(),
    /** Marks this booking's overdue open proposal expired, so it no longer blocks a new one. */
    expireOverdueProposal: (bookingId, now, trx) =>
      proposals(trx)
        .where({ booking_id: bookingId, status: 'open' })
        .where('expires_at', '<=', now)
        .update({ status: 'expired' }),
    resolveProposal: (id, status, userId, now, trx) =>
      proposals(trx)
        .where({ id, status: 'open' })
        .where('expires_at', '>', now)
        .update({ status, resolved_by: userId, resolved_at: now }),

    /** Purge (plan §6.14): expired proposals 30 days after they expired. */
    purgeExpiredProposals: (cutoff, limit) =>
      proposals()
        .where((q) => q.where('status', 'expired').orWhere('status', 'open'))
        .where('expires_at', '<', cutoff)
        .limit(limit)
        .del(),
  };
}
