import { TooManyRequestsError } from '../../core/errors/index.js';

export const HEARTBEAT_MS = 25_000;
export const MAX_STREAMS_PER_USER = 3;

/**
 * `GET /notifications/stream` (plan A14, T4.1): Server-Sent Events for the signed-in user only.
 * Subscribes first, then replays what was missed after `Last-Event-ID`, then forwards live items,
 * skipping anything already sent. The stream ends when the access token expires (the client then
 * refreshes and reconnects), and at most 3 streams per user are open on an instance.
 */
export function createStreamHandler({ service, heartbeatMs = HEARTBEAT_MS }) {
  const open = new Map();

  return async function stream(req, res) {
    const userId = req.user.id;
    if ((open.get(userId) ?? 0) >= MAX_STREAMS_PER_USER) {
      throw new TooManyRequestsError('Too many open notification streams', {
        code: 'TOO_MANY_STREAMS',
      });
    }
    open.set(userId, (open.get(userId) ?? 0) + 1);

    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    res.write('retry: 5000\n\n');

    let lastSent = Number(req.get('Last-Event-ID') ?? req.query.lastEventId) || 0;
    let replaying = true;
    const queued = [];
    const send = (item) => {
      if (item.id <= lastSent) return;
      lastSent = item.id;
      res.write(`id: ${item.id}\nevent: notification\ndata: ${JSON.stringify(item)}\n\n`);
    };

    let closed = false;
    const timers = [];
    let unsubscribe = null;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      timers.forEach(clearTimeout);
      clearInterval(heartbeat);
      unsubscribe?.();
      const count = (open.get(userId) ?? 1) - 1;
      if (count > 0) open.set(userId, count);
      else open.delete(userId);
    };
    req.on('close', cleanup);

    const heartbeat = setInterval(() => res.write(': ping\n\n'), heartbeatMs);
    heartbeat.unref?.();
    if (req.accessExpiresAt) {
      const end = setTimeout(
        () => {
          res.write('event: reauth\ndata: {}\n\n');
          res.end();
          cleanup();
        },
        Math.max(0, req.accessExpiresAt - Date.now()),
      );
      end.unref?.();
      timers.push(end);
    }

    unsubscribe = await service.subscribe(userId, (item) =>
      replaying ? queued.push(item) : send(item),
    );
    if (closed) {
      unsubscribe();
      return;
    }
    if (lastSent) for (const item of await service.since(userId, lastSent)) send(item);
    replaying = false;
    for (const item of queued.sort((a, b) => a.id - b.id)) send(item);
    res.write('event: ready\ndata: {}\n\n');
  };
}
