import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { approvedProvider, requestPayload, verifiedSeeker } from '../helpers/bookings.js';
import { createAdminDb } from '../helpers/db.js';
import { MUMBAI } from '../helpers/geo.js';
import { completeProvider, seekerProfilePayload } from '../helpers/profiles.js';

const send = (seeker, profileId, overrides) =>
  seeker.agent.post('/api/v1/care-requests').send(requestPayload(profileId, overrides));
const overdue = (db, id) =>
  db('care_requests')
    .where({ id })
    .update({ expires_at: new Date(Date.now() - 1000) });

describe('care requests backend', () => {
  let ctx;
  let db;
  beforeAll(() => {
    ctx = buildTestApp();
    db = createAdminDb();
  });
  afterAll(async () => {
    await db.destroy();
    await ctx.close();
  });

  it('accepting creates exactly one booking and notifies both sides', async () => {
    const seeker = await verifiedSeeker(ctx);
    const provider = await approvedProvider(ctx);
    const created = await send(seeker, provider.profileId, { proposedHourlyRate: 50_000 }).expect(
      201,
    );
    expect(created.body.data).toMatchObject({
      status: 'pending',
      providerRateAtRequest: 45_000,
      proposedHourlyRate: 50_000,
    });

    const received = await provider.agent.get('/api/v1/care-requests/received').expect(200);
    const seen = received.body.data.find((r) => r.id === created.body.data.id);
    expect(seen.seeker).toMatchObject({ firstName: 'Sita', city: 'New Delhi' });
    expect(seen.seeker).not.toHaveProperty('phone');
    const note = await ctx
      .db('notifications')
      .where({ user_id: provider.user.id, type: 'careRequest.created' });
    expect(note).toHaveLength(1);

    const url = `/api/v1/care-requests/${created.body.data.id}`;
    const [first, second] = await Promise.all([
      provider.agent.post(`${url}/accept`).send({}),
      provider.agent.post(`${url}/accept`).send({}),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const bookings = await db('bookings').where({ request_id: created.body.data.id });
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      hourly_rate: 50_000,
      total_amount: 50_000 * 4 * 5,
      service_postal_code: '110001',
    });

    await new Promise((resolve) => setTimeout(resolve, 30));
    const seekerNotes = await ctx
      .db('notifications')
      .where({ user_id: seeker.user.id })
      .orderBy('id');
    expect(seekerNotes.map((n) => n.type)).toEqual(['careRequest.accepted', 'booking.created']);
  });

  it('an overdue request cannot be accepted even before the job runs', async () => {
    const seeker = await verifiedSeeker(ctx);
    const provider = await approvedProvider(ctx);
    const created = await send(seeker, provider.profileId).expect(201);
    await overdue(db, created.body.data.id);
    const res = await provider.agent
      .post(`/api/v1/care-requests/${created.body.data.id}/accept`)
      .send({})
      .expect(409);
    expect(res.body.error.code).toBe('REQUEST_EXPIRED');
    expect(await db('bookings').where({ request_id: created.body.data.id })).toHaveLength(0);
    const view = await seeker.agent
      .get(`/api/v1/care-requests/${created.body.data.id}`)
      .expect(200);
    expect(view.body.data).toMatchObject({ status: 'expired', isExpired: true });
  });

  it('one open request per pair, and an overdue one does not block a new one', async () => {
    const seeker = await verifiedSeeker(ctx);
    const provider = await approvedProvider(ctx);
    const first = await send(seeker, provider.profileId).expect(201);
    const dup = await send(seeker, provider.profileId).expect(409);
    expect(dup.body.error.code).toBe('REQUEST_PENDING');

    await overdue(db, first.body.data.id);
    await send(seeker, provider.profileId).expect(201);
    const old = await db('care_requests').where({ id: first.body.data.id }).first();
    expect(old.status).toBe('expired');
  });

  it('the expiry job marks overdue rows expired and emits events', async () => {
    const seeker = await verifiedSeeker(ctx);
    const provider = await approvedProvider(ctx);
    const created = await send(seeker, provider.profileId).expect(201);
    await overdue(db, created.body.data.id);
    const events = [];
    const off = ctx.eventBus.on('careRequest.expired', (payload) => events.push(payload));
    const outcome = await ctx.scheduler.runNow('expireCareRequests');
    off();
    expect(outcome.result.expired).toBeGreaterThanOrEqual(1);
    expect((await db('care_requests').where({ id: created.body.data.id }).first()).status).toBe(
      'expired',
    );
    expect(events.map((e) => e.requestId)).toContain(created.body.data.id);
  });

  it('checks verification, provider availability, distance and party access', async () => {
    const provider = await approvedProvider(ctx);
    const unverified = await registerUser(ctx, { role: 'seeker' });
    await unverified.agent
      .put('/api/v1/seekers/me/profile')
      .send(seekerProfilePayload())
      .expect(200);
    const blocked = await send(unverified, provider.profileId).expect(403);
    expect(blocked.body.error.code).toBe('VERIFICATION_REQUIRED');

    const seeker = await verifiedSeeker(ctx);
    const pending = await registerUser(ctx, { role: 'provider' });
    const pendingProfile = await completeProvider(pending.agent);
    await send(seeker, pendingProfile.id).expect(404);

    const far = await registerUser(ctx, { role: 'provider' });
    const farProfile = await completeProvider(far.agent, {}, MUMBAI);
    await ctx.modules.providerProfiles.service.setVerification(far.user.id, { status: 'approved' });
    const range = await send(seeker, farProfile.id).expect(409);
    expect(range.body.error.code).toBe('OUT_OF_RANGE');

    await provider.agent
      .put('/api/v1/providers/me/profile')
      .send({ isAvailable: false })
      .expect(200);
    const away = await send(seeker, provider.profileId).expect(409);
    expect(away.body.error.code).toBe('PROVIDER_UNAVAILABLE');
    await provider.agent
      .put('/api/v1/providers/me/profile')
      .send({ isAvailable: true })
      .expect(200);

    const created = await send(seeker, provider.profileId).expect(201);
    const stranger = await approvedProvider(ctx);
    const url = `/api/v1/care-requests/${created.body.data.id}`;
    await stranger.agent.get(url).expect(404);
    await stranger.agent.post(`${url}/accept`).send({}).expect(404);
    await provider.agent.post(`${url}/cancel`).expect(403);

    const rejected = await provider.agent
      .post(`${url}/reject`)
      .send({ note: 'Fully booked' })
      .expect(200);
    expect(rejected.body.data).toMatchObject({ status: 'rejected', responseNote: 'Fully booked' });
    const late = await seeker.agent.post(`${url}/cancel`).expect(409);
    expect(late.body.error.code).toBe('REQUEST_CLOSED');
  });

  it('caps open requests per seeker', async () => {
    const limited = buildTestApp({ envOverrides: { MAX_OPEN_REQUESTS_PER_SEEKER: '1' } });
    try {
      const seeker = await verifiedSeeker(limited);
      const a = await approvedProvider(limited);
      const b = await approvedProvider(limited);
      await send(seeker, a.profileId).expect(201);
      const capped = await send(seeker, b.profileId).expect(409);
      expect(capped.body.error.code).toBe('TOO_MANY_OPEN_REQUESTS');
    } finally {
      await limited.close();
    }
  });
});
