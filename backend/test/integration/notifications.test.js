import { EVENTS } from '@careconnect/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { accessCookie, openStream } from '../helpers/sse.js';

const isNotification = (e) => e.event === 'notification';

describe('notifications backend', () => {
  let ctx;
  let server;
  let baseUrl;
  const streams = [];
  beforeAll(async () => {
    ctx = buildTestApp();
    server = ctx.app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => {
    streams.forEach((s) => s.close());
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await ctx.close();
  });

  async function member(role = 'seeker') {
    const account = await registerUser(ctx, { role });
    return { ...account, cookie: await accessCookie(ctx, account.email, account.password) };
  }
  async function stream(account, lastEventId) {
    const s = await openStream(baseUrl, account.cookie, lastEventId);
    streams.push(s);
    await s.next((e) => e.event === 'ready');
    return s;
  }

  it('stores a notification for a domain event and pushes it only to its recipient', async () => {
    const a = await member();
    const b = await member();
    const streamA = await stream(a);
    const streamB = await stream(b);
    expect(streamA.status).toBe(200);
    expect(streamA.headers['content-type']).toMatch(/^text\/event-stream/);

    await ctx.eventBus.emit(EVENTS.VERIFICATION_DECIDED, {
      verificationId: 1,
      userId: a.user.id,
      role: 'seeker',
      decision: 'approved',
    });
    const pushed = await streamA.next(isNotification);
    expect(pushed.data).toMatchObject({ type: 'verification.decided', title: 'Identity verified' });
    expect(pushed.id).toBe(pushed.data.id);

    const feed = await a.agent.get('/api/v1/notifications').expect(200);
    expect(feed.body.data[0]).toMatchObject({ id: pushed.id, readAt: null });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(streamB.events.filter(isNotification)).toHaveLength(0);
    const feedB = await b.agent.get('/api/v1/notifications').expect(200);
    expect(feedB.body.data).toHaveLength(0);
  });

  it('replays missed items after Last-Event-ID, then streams live ones once', async () => {
    const a = await member('provider');
    const notify = (n) =>
      ctx.modules.notifications.service.notify({
        userId: a.user.id,
        type: 't',
        title: `n${n}`,
        body: 'b',
      });
    const first = await notify(1);
    await notify(2);
    await notify(3);

    const s = await stream(a, first.id);
    const replayed = s.events.filter(isNotification).map((e) => e.data.title);
    expect(replayed).toEqual(['n2', 'n3']);
    await notify(4);
    await s.next((e) => isNotification(e) && e.data.title === 'n4');
    expect(s.events.filter(isNotification).map((e) => e.data.title)).toEqual(['n2', 'n3', 'n4']);
  });

  it('read, read-all, unread count and paging', async () => {
    const a = await member();
    const b = await member();
    const items = [];
    for (let i = 0; i < 5; i += 1) {
      items.push(
        await ctx.modules.notifications.service.notify({
          userId: a.user.id,
          type: 't',
          title: `n${i}`,
          body: 'b',
        }),
      );
    }
    const count = await a.agent.get('/api/v1/notifications/unread-count').expect(200);
    expect(count.body.data.count).toBe(5);

    const page1 = await a.agent.get('/api/v1/notifications?limit=2').expect(200);
    expect(page1.body.data.map((n) => n.title)).toEqual(['n4', 'n3']);
    const page2 = await a.agent
      .get(`/api/v1/notifications?limit=2&cursor=${page1.body.meta.nextCursor}`)
      .expect(200);
    expect(page2.body.data.map((n) => n.title)).toEqual(['n2', 'n1']);

    await b.agent.post(`/api/v1/notifications/${items[0].id}/read`).expect(404);
    await a.agent.post(`/api/v1/notifications/${items[0].id}/read`).expect(204);
    await a.agent.post(`/api/v1/notifications/${items[0].id}/read`).expect(204);
    const unread = await a.agent.get('/api/v1/notifications?unread=true&limit=50').expect(200);
    expect(unread.body.data).toHaveLength(4);

    await a.agent.post('/api/v1/notifications/read-all').expect(204);
    const after = await a.agent.get('/api/v1/notifications/unread-count').expect(200);
    expect(after.body.data.count).toBe(0);
  });

  it('limits open streams per user and requires authentication', async () => {
    const a = await member();
    await stream(a);
    await stream(a);
    const third = await stream(a);
    const fourth = await openStream(baseUrl, a.cookie);
    streams.push(fourth);
    expect(fourth.status).toBe(429);
    third.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const again = await stream(a);
    expect(again.status).toBe(200);

    await request(ctx.app).get('/api/v1/notifications/stream').expect(401);
  });

  it('purges notifications older than 180 days', async () => {
    const a = await member();
    const old = await ctx.modules.notifications.service.notify({
      userId: a.user.id,
      type: 't',
      title: 'old',
      body: 'b',
    });
    await ctx
      .db('notifications')
      .where({ id: old.id })
      .update({ created_at: new Date(Date.now() - 181 * 86_400_000) });
    await ctx.modules.notifications.service.notify({
      userId: a.user.id,
      type: 't',
      title: 'new',
      body: 'b',
    });
    await ctx.scheduler.runNow('purgeExpired');
    const feed = await a.agent.get('/api/v1/notifications').expect(200);
    expect(feed.body.data.map((n) => n.title)).toEqual(['new']);
  });
});
