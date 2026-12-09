import { updateMeSchema } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { toSelf } from './users.serializer.js';

/**
 * `PATCH /users/me` (name, phone). The password change lives with the auth module, which owns the
 * credentials and the session cookies.
 */
export function createUsersRouter({ service, guards }) {
  const router = Router();
  router.patch(
    '/users/me',
    guards.authenticate,
    validate({ body: updateMeSchema }),
    async (req, res) => {
      const user = await service.updateMe(req.user.id, req.valid.body);
      return ok(res, toSelf(user, { permissions: req.user.permissions }));
    },
  );
  return router;
}
