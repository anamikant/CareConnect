import { createAuditRepository } from './audit.repository.js';

/**
 * Audit trail (plan §6.13, §8.3). `record()` is called inside the caller's transaction when the
 * audited change and its log must commit together, and before returning sensitive data (document
 * views are logged before the signed URL is handed out).
 */
export function createAuditService({ db }) {
  const repo = createAuditRepository(db);

  return {
    /**
     * @param {object} entry
     * @param {{ id: number, role: string } | null} entry.actor
     * @param {string} entry.action e.g. `admin.created`
     * @param {string} [entry.targetType]
     * @param {number} [entry.targetId]
     * @param {{ ip?: string, userAgent?: string }} [entry.request]
     * @param {object} [entry.meta] Never personal data such as emails or documents.
     * @param {import('knex').Knex.Transaction} [trx]
     */
    record({ actor, action, targetType, targetId, request, meta }, trx) {
      return repo.insert(
        {
          actor_id: actor?.id ?? null,
          actor_role: actor?.role ?? (actor ? null : 'system'),
          action,
          target_type: targetType ?? null,
          target_id: targetId ?? null,
          ip: request?.ip ? String(request.ip).slice(0, 45) : null,
          user_agent: request?.userAgent ? String(request.userAgent).slice(0, 255) : null,
          meta: meta ? JSON.stringify(meta) : null,
        },
        trx,
      );
    },

    list: (filters) => repo.list(filters),
  };
}

/** Audit row → DTO. */
export function toAuditDto(row) {
  return {
    id: row.id,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    ip: row.ip,
    meta: typeof row.meta === 'string' ? JSON.parse(row.meta) : row.meta,
    createdAt: row.created_at,
  };
}
