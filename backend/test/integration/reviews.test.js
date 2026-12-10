import { PERMISSIONS } from '@careconnect/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin, registerUser } from '../helpers/auth.js';
import { createBooking, requestPayload, verifiedSeeker } from '../helpers/bookings.js';

async function completed(ctx) {
  const setup = await createBooking(ctx);
  await setup.seeker.agent.post(`${setup.url}/confirm`).expect(200);
  await setup.provider.agent.post(`${setup.url}/start`).expect(200);
  await setup.provider.agent.post(`${setup.url}/complete`).expect(200);
  return setup;
}

describe('reviews', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  const rating = async (agent) =>
    (await agent.get(`/api/v1/providers/me/profile`).expect(200)).body.data.rating;

  it('only the seeker of a completed booking may review it, once', async () => {
    const setup = await createBooking(ctx);
    const review = `${setup.url}/review`;
    const early = await setup.seeker.agent.post(review).send({ rating: 5 }).expect(409);
    expect(early.body.error.code).toBe('BOOKING_NOT_COMPLETED');

    await setup.seeker.agent.post(`${setup.url}/confirm`).expect(200);
    await setup.provider.agent.post(`${setup.url}/start`).expect(200);
    await setup.provider.agent.post(`${setup.url}/complete`).expect(200);

    const stranger = await registerUser(ctx, { role: 'seeker' });
    await stranger.agent.post(review).send({ rating: 5 }).expect(404);
    await setup.seeker.agent.post(review).send({ rating: 6 }).expect(400);
    const created = await setup.seeker.agent
      .post(review)
      .send({ rating: 4, comment: 'Very kind' })
      .expect(201);
    expect(created.body.data).toMatchObject({ rating: 4, comment: 'Very kind' });
    const again = await setup.seeker.agent.post(review).send({ rating: 1 }).expect(409);
    expect(again.body.error.code).toBe('ALREADY_REVIEWED');

    const forProvider = await setup.provider.agent.get(review).expect(200);
    expect(forProvider.body.data.rating).toBe(4);
    const mine = await setup.seeker.agent.get('/api/v1/reviews/mine').expect(200);
    expect(mine.body.data.map((r) => r.id)).toEqual([created.body.data.id]);
  });

  it('keeps the average right after create, hide and restore', async () => {
    const first = await completed(ctx);
    const profileId = first.booking.provider_profile_id;
    await first.seeker.agent.post(`${first.url}/review`).send({ rating: 5 }).expect(201);
    expect(await rating(first.provider.agent)).toEqual({ average: 5, count: 1 });

    // A second booking with the same provider.
    const seeker2 = await verifiedSeeker(ctx);
    const req = await seeker2.agent
      .post('/api/v1/care-requests')
      .send(requestPayload(profileId))
      .expect(201);
    const accepted = await first.provider.agent
      .post(`/api/v1/care-requests/${req.body.data.id}/accept`)
      .send({})
      .expect(200);
    const url2 = `/api/v1/bookings/${accepted.body.data.bookingId}`;
    await seeker2.agent.post(`${url2}/confirm`).expect(200);
    await first.provider.agent.post(`${url2}/start`).expect(200);
    await first.provider.agent.post(`${url2}/complete`).expect(200);
    const low = await seeker2.agent.post(`${url2}/review`).send({ rating: 2 }).expect(201);
    expect(await rating(first.provider.agent)).toEqual({ average: 3.5, count: 2 });

    const { agent: moderator } = await createAdmin(ctx, [PERMISSIONS.REVIEWS_MODERATE]);
    const { agent: other } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    await other
      .post(`/api/v1/admin/reviews/${low.body.data.id}/hide`)
      .send({ reason: 'Abusive' })
      .expect(403);
    await moderator.post(`/api/v1/admin/reviews/${low.body.data.id}/hide`).send({}).expect(400);
    await moderator
      .post(`/api/v1/admin/reviews/${low.body.data.id}/hide`)
      .send({ reason: 'Abusive language' })
      .expect(200);
    expect(await rating(first.provider.agent)).toEqual({ average: 5, count: 1 });
    await moderator
      .post(`/api/v1/admin/reviews/${low.body.data.id}/hide`)
      .send({ reason: 'again' })
      .expect(409);

    const visible = await seeker2.agent.get(`/api/v1/providers/${profileId}/reviews`).expect(200);
    expect(visible.body.data.map((r) => r.rating)).toEqual([5]);
    const audit = await ctx
      .db('audit_logs')
      .where({ action: 'review.hidden', target_id: low.body.data.id });
    expect(audit).toHaveLength(1);

    await moderator.post(`/api/v1/admin/reviews/${low.body.data.id}/restore`).expect(200);
    expect(await rating(first.provider.agent)).toEqual({ average: 3.5, count: 2 });
    const list = await moderator.get('/api/v1/admin/reviews?status=visible&limit=50').expect(200);
    expect(list.body.data.map((r) => r.id)).toContain(low.body.data.id);
  });
});
