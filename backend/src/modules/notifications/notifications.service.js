import { json } from '../../core/utils/rows.js';
import { createNotificationsRepository } from './notifications.repository.js';
import { TEMPLATES } from './notifications.templates.js';

export const RETENTION_DAYS = 180;
export const channelFor = (userId) => `notif:${userId}`;

export function toNotificationDto(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    data: json(row.data, {}),
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

/**
 * Notifications (plan A14): each one is **saved first, then published** on `notif:{userId}`, so a
 * client that misses the push still finds it in the feed or through `Last-Event-ID` catch-up.
 * Nobody imports this module: it only listens to domain events.
 */
export function createNotificationsService({ db, pubsub, eventBus, logger }) {
  const repo = createNotificationsRepository(db);

  async function notify({ userId, type, title, body, data }) {
    const row = await repo.insert({
      user_id: userId,
      type,
      title: title.slice(0, 120),
      body: body.slice(0, 500),
      data: data ? JSON.stringify(data) : null,
    });
    const dto = toNotificationDto(row);
    try {
      await pubsub.publish(channelFor(userId), dto);
    } catch (err) {
      // Stored already: the client gets it on its next catch-up.
      logger?.warn({ err }, 'could not publish a notification');
    }
    return dto;
  }

  for (const [event, template] of Object.entries(TEMPLATES)) {
    eventBus?.on(event, async (payload) => {
      for (const item of template(payload ?? {})) {
        if (item.userId) await notify(item);
      }
    });
  }

  return {
    notify,

    async list(userId, { cursor, limit, unreadOnly }) {
      const beforeId = cursor
        ? Number(Buffer.from(cursor, 'base64url').toString('utf8')) || null
        : null;
      const rows = await repo.list({ userId, beforeId, limit, unreadOnly });
      const items = rows.slice(0, limit).map(toNotificationDto);
      const nextCursor =
        rows.length > limit ? Buffer.from(String(items.at(-1).id)).toString('base64url') : null;
      return { items, nextCursor };
    },

    since: async (userId, afterId, limit = 100) =>
      (await repo.since(userId, afterId, limit)).map(toNotificationDto),

    unreadCount: (userId) => repo.unreadCount(userId),

    /** Idempotent; another user's id behaves like a missing one (404). */
    async markRead(userId, id) {
      const changed = await repo.markRead(userId, id, new Date());
      if (!changed && !(await repo.exists(userId, id))) return false;
      return true;
    },

    markAllRead: (userId) => repo.markAllRead(userId, new Date()),

    subscribe: (userId, handler) => pubsub.subscribe(channelFor(userId), handler),

    purge: (limit) =>
      repo.purgeOlderThan(new Date(Date.now() - RETENTION_DAYS * 86_400_000), limit),
  };
}
