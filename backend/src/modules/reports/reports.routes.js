import {
  adminReportListQuerySchema,
  createReportSchema,
  handleReportSchema,
  idSchema,
  PERMISSIONS,
} from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { created, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { auditRequest } from '../audit/index.js';

/** `POST /reports` for members; `/admin/reports` for admins with `reports.manage` (plan §7). */
export function createReportsRouter({ service, guards }) {
  const router = Router();
  const member = [guards.authenticate, guards.requireRole('seeker', 'provider')];
  const manage = [
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.REPORTS_MANAGE),
  ];

  router.post('/reports', ...member, validate({ body: createReportSchema }), async (req, res) =>
    created(res, await service.create(req.user, req.valid.body)),
  );

  router.get(
    '/admin/reports',
    ...manage,
    validate({ query: adminReportListQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.adminList(req.valid.query);
      return ok(res, items, { nextCursor });
    },
  );

  router.post(
    '/admin/reports/:id/resolve',
    ...manage,
    validate({ params: z.object({ id: idSchema }), body: handleReportSchema }),
    async (req, res) =>
      ok(
        res,
        await service.handle(
          { id: req.user.id, role: req.user.role },
          req.valid.params.id,
          req.valid.body,
          auditRequest(req),
        ),
      ),
  );

  return router;
}
