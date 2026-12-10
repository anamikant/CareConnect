import {
  adminUserActionSchema,
  adminUserListQuerySchema,
  idSchema,
  PERMISSIONS,
} from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { auditRequest } from '../audit/index.js';

/** `/admin/users` (plan §7): `users.read` to look, `users.manage` to change. */
export function createAdminUsersRouter({ service, guards }) {
  const router = Router();
  const admin = (permission) => [
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(permission),
  ];
  const byId = validate({ params: z.object({ id: idSchema }) });
  const actorOf = (req) => ({ id: req.user.id, role: req.user.role });

  router.get(
    '/admin/users',
    ...admin(PERMISSIONS.USERS_READ),
    validate({ query: adminUserListQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.list(req.valid.query);
      return ok(res, items, { nextCursor });
    },
  );

  router.get('/admin/users/:id', ...admin(PERMISSIONS.USERS_READ), byId, async (req, res) =>
    ok(res, await service.get(req.valid.params.id)),
  );

  const withReason = [
    ...admin(PERMISSIONS.USERS_MANAGE),
    validate({ params: z.object({ id: idSchema }), body: adminUserActionSchema }),
  ];
  for (const action of ['suspend', 'reactivate']) {
    router.post(`/admin/users/:id/${action}`, ...withReason, async (req, res) =>
      ok(
        res,
        await service.setStatus(
          action,
          actorOf(req),
          req.valid.params.id,
          req.valid.body,
          auditRequest(req),
        ),
      ),
    );
  }
  router.post('/admin/users/:id/delete', ...withReason, async (req, res) =>
    ok(
      res,
      await service.remove(actorOf(req), req.valid.params.id, req.valid.body, auditRequest(req)),
    ),
  );

  return router;
}
