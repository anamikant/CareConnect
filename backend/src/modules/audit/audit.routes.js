import { auditLogQuerySchema, PERMISSIONS } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { toAuditDto } from './audit.service.js';

/** `GET /admin/audit-logs` (plan §7): newest first, filtered; requires `audit.read`. */
export function createAuditRouter({ service, guards }) {
  const router = Router();
  router.get(
    '/admin/audit-logs',
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.AUDIT_READ),
    validate({ query: auditLogQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.list(req.valid.query);
      return ok(res, items.map(toAuditDto), { nextCursor });
    },
  );
  return router;
}
