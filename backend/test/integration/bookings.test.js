import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { createBooking, daysFromNow } from '../helpers/bookings.js';

describe('bookings domain', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('runs the full lifecycle with server-side totals, numbers and an event trail', async () => {
    const { seeker, provider, booking, url } = await createBooking(ctx, {
      rate: 40_000,
      hours: 4,
      days: 5,
    });
    expect(booking.booking_number).toMatch(
      new RegExp(`^CC-\\d{4}-${String(booking.id).padStart(6, '0')}$`),
    );

    const before = await seeker.agent.get(url).expect(200);
    expect(before.body.data).toMatchObject({
      status: 'pending_confirmation',
      totalAmount: 40_000 * 4 * 5,
      contactRevealed: false,
      serviceAddress: null,
      provider: { name: 'Pia', phone: null },
    });

    await seeker.agent.post(`${url}/confirm`).expect(200);
    const confirmed = await provider.agent.get(url).expect(200);
    expect(confirmed.body.data).toMatchObject({
      status: 'confirmed',
      contactRevealed: true,
      seeker: { name: 'Sita Seeker', phone: seeker.phone },
      serviceAddress: { line1: '12 Janpath', postalCode: '110001' },
    });

    await provider.agent.post(`${url}/start`).expect(200);
    const done = await provider.agent.post(`${url}/complete`).expect(200);
    expect(done.body.data.status).toBe('completed');

    const events = await seeker.agent.get(`${url}/events`).expect(200);
    expect(events.body.data.map((e) => e.type)).toEqual([
      'created',
      'confirmed',
      'started',
      'completed',
    ]);
    const notes = await ctx
      .db('notifications')
      .where({ user_id: provider.user.id, type: 'booking.confirmed' });
    expect(notes).toHaveLength(1);
  });

  it('rejects forbidden transitions with 403 or 409', async () => {
    const { seeker, provider, url } = await createBooking(ctx);
    await provider.agent.post(`${url}/confirm`).expect(403);
    await seeker.agent.post(`${url}/start`).expect(403);
    const early = await provider.agent.post(`${url}/complete`).expect(409);
    expect(early.body.error.code).toBe('INVALID_TRANSITION');
    await seeker.agent.post(`${url}/cancel`).send({}).expect(400);
    await seeker.agent.post(`${url}/cancel`).send({ reason: 'Plans changed' }).expect(200);
    await seeker.agent.post(`${url}/confirm`).expect(409);
    await provider.agent.post(`${url}/cancel`).send({ reason: 'again' }).expect(409);

    const future = await createBooking(ctx, { startDate: daysFromNow(3) });
    await future.seeker.agent.post(`${future.url}/confirm`).expect(200);
    const tooEarly = await future.provider.agent.post(`${future.url}/start`).expect(409);
    expect(tooEarly.body.error.code).toBe('TOO_EARLY');
  });

  it('two concurrent confirms produce exactly one success', async () => {
    const { seeker, url } = await createBooking(ctx);
    const results = await Promise.all([
      seeker.agent.post(`${url}/confirm`),
      seeker.agent.post(`${url}/confirm`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const events = await seeker.agent.get(`${url}/events`).expect(200);
    expect(events.body.data.filter((e) => e.type === 'confirmed')).toHaveLength(1);
  });

  it('change proposals: one open at a time, acceptance recalculates the total', async () => {
    const { seeker, provider, url } = await createBooking(ctx, { rate: 40_000, hours: 4, days: 5 });
    const proposed = await provider.agent
      .post(`${url}/changes`)
      .send({ hourlyRate: 50_000, durationDays: 6 })
      .expect(201);
    expect(proposed.body.data.status).toBe('open');
    const second = await seeker.agent.post(`${url}/changes`).send({ hoursPerDay: 2 }).expect(409);
    expect(second.body.error.code).toBe('PROPOSAL_OPEN');
    await provider.agent.post(`${url}/changes/${proposed.body.data.id}/accept`).expect(403);

    const view = await seeker.agent.get(url).expect(200);
    expect(view.body.data.openProposal.changes).toEqual({ hourlyRate: 50_000, durationDays: 6 });

    const accepted = await seeker.agent
      .post(`${url}/changes/${proposed.body.data.id}/accept`)
      .expect(200);
    expect(accepted.body.data).toMatchObject({
      hourlyRate: 50_000,
      durationDays: 6,
      totalAmount: 50_000 * 4 * 6,
      openProposal: null,
    });
    await seeker.agent.post(`${url}/changes/${proposed.body.data.id}/reject`).expect(409);

    const next = await seeker.agent.post(`${url}/changes`).send({ hoursPerDay: 2 }).expect(201);
    await provider.agent.post(`${url}/changes/${next.body.data.id}/reject`).expect(200);
    const unchanged = await seeker.agent.get(url).expect(200);
    expect(unchanged.body.data.hoursPerDay).toBe(4);

    const events = await provider.agent.get(`${url}/events`).expect(200);
    expect(events.body.data.map((e) => e.type)).toEqual([
      'created',
      'change_proposed',
      'change_accepted',
      'change_proposed',
      'change_rejected',
    ]);
    expect(events.body.data[2].diff.after.totalAmount).toBe(1_200_000);
  });

  it('requirements by the seeker, payment status by the provider', async () => {
    const { seeker, provider, url } = await createBooking(ctx);
    const updated = await seeker.agent
      .patch(`${url}/requirements`)
      .send({ serviceRequirements: ['Wheelchair'], emergencyInstructions: 'Call Ravi' })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      serviceRequirements: ['Wheelchair'],
      emergencyInstructions: 'Call Ravi',
    });
    await provider.agent
      .patch(`${url}/requirements`)
      .send({ emergencyInstructions: 'x' })
      .expect(403);

    await provider.agent.patch(`${url}/payment-status`).send({ paymentStatus: 'paid' }).expect(409);
    await seeker.agent.post(`${url}/confirm`).expect(200);
    await seeker.agent.patch(`${url}/payment-status`).send({ paymentStatus: 'paid' }).expect(403);
    const paid = await provider.agent
      .patch(`${url}/payment-status`)
      .send({ paymentStatus: 'paid' })
      .expect(200);
    expect(paid.body.data.paymentStatus).toBe('paid');
  });

  it('non-parties get 404 and lists are scoped to the caller', async () => {
    const { seeker, provider, booking, url } = await createBooking(ctx);
    const stranger = await registerUser(ctx, { role: 'seeker' });
    await stranger.agent.get(url).expect(404);
    await stranger.agent.get(`${url}/events`).expect(404);
    await stranger.agent.post(`${url}/confirm`).expect(404);
    await stranger.agent.post(`${url}/changes`).send({ hoursPerDay: 2 }).expect(404);

    const mine = await seeker.agent.get('/api/v1/bookings').expect(200);
    expect(mine.body.data.map((b) => b.id)).toEqual([booking.id]);
    const theirs = await provider.agent
      .get('/api/v1/bookings?status=pending_confirmation')
      .expect(200);
    expect(theirs.body.data.map((b) => b.id)).toEqual([booking.id]);
    const none = await stranger.agent.get('/api/v1/bookings').expect(200);
    expect(none.body.data).toHaveLength(0);
  });
});
