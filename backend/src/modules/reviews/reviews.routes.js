import {
  adminReviewListQuerySchema,
  bookingParamsSchema,
  createReviewSchema,
  idSchema,
  moderateReviewSchema,
  PERMISSIONS,
  providerReviewsParamsSchema,
  reviewListQuerySchema,
} from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { created, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { auditRequest } from '../audit/index.js';

/** Reviews (plan §7): seekers write them, everyone signed in reads visible ones, admins moderate. */
export function createReviewsRouter({ service, guards }) {
  const router = Router();
  const seeker = [guards.authenticate, guards.requireRole('seeker')];
  const party = [guards.authenticate, guards.requireRole('seeker', 'provider')];
  const moderator = [
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.REVIEWS_MODERATE),
  ];
  const actorOf = (req) => ({ id: req.user.id, role: req.user.role });
  const page = (res, { items, nextCursor }) => ok(res, items, { nextCursor });

  router.post(
    '/bookings/:id/review',
    ...seeker,
    validate({ params: bookingParamsSchema, body: createReviewSchema }),
    async (req, res) =>
      created(res, await service.create(req.user, req.valid.params.id, req.valid.body)),
  );
  router.get(
    '/bookings/:id/review',
    ...party,
    validate({ params: bookingParamsSchema }),
    async (req, res) => ok(res, await service.forBooking(req.user, req.valid.params.id)),
  );
  router.get(
    '/reviews/mine',
    ...seeker,
    validate({ query: reviewListQuerySchema }),
    async (req, res) => page(res, await service.mine(req.user, req.valid.query)),
  );
  router.get(
    '/providers/:profileId/reviews',
    guards.authenticate,
    validate({ params: providerReviewsParamsSchema, query: reviewListQuerySchema }),
    async (req, res) =>
      page(res, await service.forProvider(req.valid.params.profileId, req.valid.query)),
  );

  router.get(
    '/admin/reviews',
    ...moderator,
    validate({ query: adminReviewListQuerySchema }),
    async (req, res) => page(res, await service.adminList(req.valid.query)),
  );
  router.post(
    '/admin/reviews/:id/hide',
    ...moderator,
    validate({ params: z.object({ id: idSchema }), body: moderateReviewSchema }),
    async (req, res) =>
      ok(
        res,
        await service.hide(
          actorOf(req),
          req.valid.params.id,
          req.valid.body.reason,
          auditRequest(req),
        ),
      ),
  );
  router.post(
    '/admin/reviews/:id/restore',
    ...moderator,
    validate({ params: z.object({ id: idSchema }) }),
    async (req, res) =>
      ok(res, await service.restore(actorOf(req), req.valid.params.id, auditRequest(req))),
  );

  return router;
}
