import { availabilitySchema, providerProfileSchema } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `GET/PUT /providers/me/profile` and `PUT /providers/me/availability` (providers only). */
export function createProviderProfilesRouter({ service, guards }) {
  const router = Router();
  const provider = [guards.authenticate, guards.requireRole('provider')];

  router.get('/providers/me/profile', ...provider, async (req, res) =>
    ok(res, await service.getSelf(req.user.id)),
  );

  router.put(
    '/providers/me/profile',
    ...provider,
    validate({ body: providerProfileSchema }),
    async (req, res) => ok(res, await service.save(req.user.id, req.valid.body)),
  );

  router.put(
    '/providers/me/availability',
    ...provider,
    validate({ body: availabilitySchema }),
    async (req, res) => ok(res, await service.setAvailability(req.user.id, req.valid.body.slots)),
  );

  return router;
}
