import { providerProfileParamsSchema, providerSearchQuerySchema } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `GET /providers/search` and `GET /providers/:profileId` (plan §7). */
export function createDiscoveryRouter({ service, guards }) {
  const router = Router();
  const viewers = [guards.authenticate, guards.requireRole('seeker', 'admin')];

  router.get(
    '/providers/search',
    ...viewers,
    validate({ query: providerSearchQuerySchema }),
    async (req, res) => {
      const { items, meta } = await service.search(req.valid.query);
      return ok(res, items, meta);
    },
  );

  router.get(
    '/providers/:profileId',
    ...viewers,
    validate({ params: providerProfileParamsSchema }),
    async (req, res) => ok(res, await service.getProvider(req.valid.params.profileId)),
  );

  return router;
}
