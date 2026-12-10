import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `verifications` (plan §6.6). */
export function createVerificationRepository(db) {
  const q = (trx) => (trx ?? db)('verifications');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },

    findById: (id, trx) => q(trx).where({ id }).first(),

    latestForUser: (userId) =>
      q().where({ user_id: userId }).orderBy('created_at', 'desc').orderBy('id', 'desc').first(),

    countForUser: (userId) =>
      q()
        .where({ user_id: userId })
        .count({ n: '*' })
        .first()
        .then((row) => Number(row.n)),

    update: (id, columns, trx) => q(trx).where({ id }).update(columns),

    /** Conditional decision: only a pending row changes. Resolves to the affected row count. */
    decide: (id, columns, trx) => q(trx).where({ id, status: 'pending' }).update(columns),

    /** Keyset page by status. The pending queue is oldest first; decided lists newest first. */
    async list({ status, cursor, limit }) {
      const query = q()
        .select('id', 'user_id', 'role', 'status', 'document_type', 'face_match_similarity')
        .select('reviewed_by', 'reviewed_at', 'created_at')
        .where({ status });
      const rows = await applyKeyset(query, {
        cursor,
        limit,
        direction: status === 'pending' ? 'asc' : 'desc',
      });
      return toKeysetPage(rows, limit);
    },

    /** Rows whose files are due for deletion. */
    dueForPurge: (limit, now) =>
      q()
        .select('id', 'document_key', 'live_photo_key')
        .where('files_purge_after', '<=', now)
        .whereNull('files_purged_at')
        .orderBy('files_purge_after')
        .limit(limit),

    markPurged: (id, now) =>
      q().where({ id }).update({ document_key: null, live_photo_key: null, files_purged_at: now }),
  };
}
