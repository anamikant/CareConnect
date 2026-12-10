import {
  careRequestListQuerySchema,
  careRequestParamsSchema,
  createCareRequestSchema,
  respondCareRequestSchema,
} from '@careconnect/shared';
import { Router } from 'express';
import { created, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `/care-requests` (plan §7): seekers send, providers answer; only the two parties see one. */
export function createCareRequestsRouter({ service, guards }) {
  const router = Router();
  const seeker = [guards.authenticate, guards.requireRole('seeker')];
  const provider = [guards.authenticate, guards.requireRole('provider')];
  const party = [guards.authenticate, guards.requireRole('seeker', 'provider')];
  const listQuery = validate({ query: careRequestListQuerySchema });
  const byId = validate({ params: careRequestParamsSchema });
  const respond = validate({ params: careRequestParamsSchema, body: respondCareRequestSchema });

  router.post(
    '/care-requests',
    ...seeker,
    validate({ body: createCareRequestSchema }),
    async (req, res) => created(res, await service.create(req.user, req.valid.body)),
  );

  const list = async (req, res) => {
    const { items, nextCursor } = await service.list(req.user, req.valid.query);
    return ok(res, items, { nextCursor });
  };
  router.get('/care-requests/sent', ...seeker, listQuery, list);
  router.get('/care-requests/received', ...provider, listQuery, list);

  router.get('/care-requests/:id', ...party, byId, async (req, res) =>
    ok(res, await service.get(req.valid.params.id, req.user)),
  );
  router.post('/care-requests/:id/cancel', ...seeker, byId, async (req, res) =>
    ok(res, await service.cancel(req.valid.params.id, req.user)),
  );
  router.post('/care-requests/:id/accept', ...provider, respond, async (req, res) =>
    ok(res, await service.accept(req.valid.params.id, req.user, req.valid.body)),
  );
  router.post('/care-requests/:id/reject', ...provider, respond, async (req, res) =>
    ok(res, await service.reject(req.valid.params.id, req.user, req.valid.body)),
  );

  return router;
}
