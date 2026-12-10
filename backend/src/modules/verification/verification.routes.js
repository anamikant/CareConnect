import {
  idSchema,
  PERMISSIONS,
  verificationDecisionSchema,
  verificationFileParamsSchema,
  verificationListQuerySchema,
  verificationSubmitSchema,
} from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { created, ok } from '../../core/http/index.js';
import { upload, validate } from '../../core/middleware/index.js';
import { auditRequest } from '../audit/index.js';
import { toOwnDto } from './verification.serializer.js';

const params = z.object({ id: idSchema });

/**
 * `/verification` for seekers and providers, `/admin/verifications` for reviewers with
 * `verification.review` (plan §7).
 */
export function createVerificationRouter({ service, guards, logger }) {
  const router = Router();
  const member = [guards.authenticate, guards.requireRole('seeker', 'provider')];
  const reviewer = [
    guards.authenticate,
    guards.requireRole('admin'),
    guards.requirePermission(PERMISSIONS.VERIFICATION_REVIEW),
  ];
  const actorOf = (req) => ({ id: req.user.id, role: req.user.role });

  router.get('/verification/me', ...member, async (req, res) =>
    ok(res, await service.getMine(req.user)),
  );

  router.post(
    '/verification',
    ...member,
    ...upload({
      document: { kinds: ['image', 'pdf'], required: true },
      livePhoto: { kinds: ['image'], required: true },
    }),
    validate({ body: verificationSubmitSchema }),
    async (req, res) => {
      const { id, row } = await service.submit(
        req.user,
        req.valid.body,
        req.uploads,
        auditRequest(req),
      );
      // Advisory only and never blocking: runs after the response.
      service.runFaceMatch(id).catch((err) => logger?.warn({ err }, 'face match crashed'));
      return created(res, toOwnDto(row));
    },
  );

  router.get(
    '/admin/verifications',
    ...reviewer,
    validate({ query: verificationListQuerySchema }),
    async (req, res) => {
      const { items, nextCursor } = await service.list(req.valid.query);
      return ok(res, items, { nextCursor });
    },
  );

  router.get('/admin/verifications/:id', ...reviewer, validate({ params }), async (req, res) =>
    ok(res, await service.getForReview(req.valid.params.id)),
  );

  router.get(
    '/admin/verifications/:id/files/:kind',
    ...reviewer,
    validate({ params: verificationFileParamsSchema }),
    async (req, res) => {
      const { id, kind } = req.valid.params;
      res.set('Cache-Control', 'no-store');
      return ok(res, await service.fileUrl(actorOf(req), id, kind, auditRequest(req)));
    },
  );

  router.post(
    '/admin/verifications/:id/decision',
    ...reviewer,
    validate({ params, body: verificationDecisionSchema }),
    async (req, res) =>
      ok(
        res,
        await service.decide(actorOf(req), req.valid.params.id, req.valid.body, auditRequest(req)),
      ),
  );

  return router;
}
