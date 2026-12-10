import { idSchema, paginationSchema } from '@careconnect/shared';
import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../../core/errors/index.js';
import { noContent, ok } from '../../core/http/index.js';
import { validate } from '../../core/middleware/index.js';
import { createStreamHandler } from './notifications.stream.js';

const listQuery = paginationSchema.and(
  z.object({
    unread: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  }),
);

/** `/notifications` for every signed-in user (plan §7). Users only ever see their own. */
export function createNotificationsRouter({ service, guards, heartbeatMs }) {
  const router = Router();
  const auth = guards.authenticate;

  router.get('/notifications', auth, validate({ query: listQuery }), async (req, res) => {
    const { cursor, limit, unread } = req.valid.query;
    const { items, nextCursor } = await service.list(req.user.id, {
      cursor,
      limit,
      unreadOnly: unread,
    });
    return ok(res, items, { nextCursor });
  });

  router.get('/notifications/unread-count', auth, async (req, res) =>
    ok(res, { count: await service.unreadCount(req.user.id) }),
  );

  router.post('/notifications/read-all', auth, async (req, res) => {
    await service.markAllRead(req.user.id);
    return noContent(res);
  });

  router.post(
    '/notifications/:id/read',
    auth,
    validate({ params: z.object({ id: idSchema }) }),
    async (req, res) => {
      if (!(await service.markRead(req.user.id, req.valid.params.id))) {
        throw new NotFoundError('Notification not found');
      }
      return noContent(res);
    },
  );

  router.get('/notifications/stream', auth, createStreamHandler({ service, heartbeatMs }));

  return router;
}
