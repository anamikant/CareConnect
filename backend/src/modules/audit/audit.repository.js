import { applyKeyset, toKeysetPage } from '../../core/utils/pagination.js';

/** All SQL for `audit_logs` (plan §6.13). Insert and read only: the table is append-only. */
export function createAuditRepository(db) {
  const q = (trx) => (trx ?? db)('audit_logs');

  return {
    async insert(row, trx) {
      const [id] = await q(trx).insert(row);
      return id;
    },

    /** Keyset page, newest first, optionally filtered. */
    async list({ cursor, limit, actorId, action, targetType, targetId }) {
      const query = q().select('*');
      if (actorId) query.where('actor_id', actorId);
      if (action) query.where('action', action);
      if (targetType) query.where('target_type', targetType);
      if (targetId) query.where('target_id', targetId);
      const rows = await applyKeyset(query, { cursor, limit });
      return toKeysetPage(rows, limit);
    },
  };
}
