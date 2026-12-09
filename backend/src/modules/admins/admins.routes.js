import {
  idSchema,
  inviteAdminSchema,
  PERMISSIONS,
  updatePermissionsSchema,
} from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { created, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { auditRequest } from '../audit/index.js';

function toAdminDto(admin) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    status: admin.status,
    pending: !admin.email_verified_at,
    lastLoginAt: admin.last_login_at ?? null,
    createdAt: admin.created_at,
    permissions: admin.permissions ?? [],
  };
}

/** `/admin/admins` (plan §7): list, invite, change permissions. Requires `admins.manage`. */
export function createAdminsRouter({ service, guards }) {
  const router = Router();
  const manage = [
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.ADMINS_MANAGE),
  ];
  const actorOf = (req) => ({ id: req.user.id, role: req.user.role });

  router.get('/admin/admins', ...manage, async (_req, res) => {
    const admins = await service.list();
    return ok(res, admins.map(toAdminDto));
  });

  router.post(
    '/admin/admins',
    ...manage,
    validate({ body: inviteAdminSchema }),
    async (req, res) => {
      const admin = await service.invite(actorOf(req), req.valid.body, auditRequest(req));
      return created(res, toAdminDto(admin));
    },
  );

  router.patch(
    '/admin/admins/:id/permissions',
    ...manage,
    validate({ params: z.object({ id: idSchema }), body: updatePermissionsSchema }),
    async (req, res) => {
      const result = await service.setPermissions(
        actorOf(req),
        req.valid.params.id,
        req.valid.body.permissions,
        auditRequest(req),
      );
      return ok(res, { id: req.valid.params.id, permissions: result.after });
    },
  );

  return router;
}
