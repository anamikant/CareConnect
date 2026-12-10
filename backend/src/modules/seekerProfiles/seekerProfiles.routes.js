import { seekerProfileSchema } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `GET/PUT /seekers/me/profile` (seekers only). */
export function createSeekerProfilesRouter({ service, guards }) {
  const router = Router();
  const seeker = [guards.authenticate, guards.requireRole('seeker')];

  router.get('/seekers/me/profile', ...seeker, async (req, res) =>
    ok(res, await service.getSelf(req.user.id)),
  );

  router.put(
    '/seekers/me/profile',
    ...seeker,
    validate({ body: seekerProfileSchema }),
    async (req, res) => ok(res, await service.save(req.user.id, req.valid.body)),
  );

  return router;
}
