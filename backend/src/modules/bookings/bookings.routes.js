import {
  adminBookingListQuerySchema,
  bookingListQuerySchema,
  bookingParamsSchema,
  bookingRequirementsSchema,
  cancelBookingSchema,
  changeParamsSchema,
  changeProposalSchema,
  paymentStatusSchema,
  PERMISSIONS,
} from '@careconnect/shared';
import { Router } from 'express';
import { created, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';

/** `/bookings` (plan §7): parties only; anyone else gets 404. */
export function createBookingsRouter({ service, guards }) {
  const router = Router();
  const party = [guards.authenticate, guards.requireRole('seeker', 'provider')];
  const byId = validate({ params: bookingParamsSchema });

  router.get(
    '/admin/bookings',
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.BOOKINGS_READ),
    validate({ query: adminBookingListQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.adminList(req.valid.query);
      return ok(res, items, { nextCursor });
    },
  );

  router.get(
    '/bookings',
    ...party,
    validate({ query: bookingListQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.list(req.user, req.valid.query);
      return ok(res, items, { nextCursor });
    },
  );

  router.get('/bookings/:id', ...party, byId, async (req, res) =>
    ok(res, await service.get(req.valid.params.id, req.user)),
  );

  router.get('/bookings/:id/events', ...party, byId, async (req, res) =>
    ok(res, await service.events(req.valid.params.id, req.user)),
  );

  for (const action of ['confirm', 'start', 'complete']) {
    router.post(`/bookings/:id/${action}`, ...party, byId, async (req, res) =>
      ok(res, await service.transition(action, req.valid.params.id, req.user)),
    );
  }

  router.post(
    '/bookings/:id/cancel',
    ...party,
    validate({ params: bookingParamsSchema, body: cancelBookingSchema }),
    async (req, res) =>
      ok(res, await service.transition('cancel', req.valid.params.id, req.user, req.valid.body)),
  );

  router.patch(
    '/bookings/:id/requirements',
    ...party,
    validate({ params: bookingParamsSchema, body: bookingRequirementsSchema }),
    async (req, res) =>
      ok(res, await service.updateRequirements(req.valid.params.id, req.user, req.valid.body)),
  );

  router.patch(
    '/bookings/:id/payment-status',
    ...party,
    validate({ params: bookingParamsSchema, body: paymentStatusSchema }),
    async (req, res) =>
      ok(
        res,
        await service.updatePaymentStatus(
          req.valid.params.id,
          req.user,
          req.valid.body.paymentStatus,
        ),
      ),
  );

  router.post(
    '/bookings/:id/changes',
    ...party,
    validate({ params: bookingParamsSchema, body: changeProposalSchema }),
    async (req, res) =>
      created(res, await service.proposeChange(req.valid.params.id, req.user, req.valid.body)),
  );

  for (const [action, accept] of [
    ['accept', true],
    ['reject', false],
  ]) {
    router.post(
      `/bookings/:id/changes/:changeId/${action}`,
      ...party,
      validate({ params: changeParamsSchema }),
      async (req, res) =>
        ok(
          res,
          await service.resolveChange(
            req.valid.params.id,
            req.valid.params.changeId,
            req.user,
            accept,
          ),
        ),
    );
  }

  return router;
}
