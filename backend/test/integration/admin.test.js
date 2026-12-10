import { PERMISSIONS } from '@careconnect/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin, loginAgent, registerUser } from '../helpers/auth.js';
import { createBooking } from '../helpers/bookings.js';

const api = (path) => `/api/v1${path}`;

describe('admin backend', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  const audits = (action, targetId) => ctx.db('audit_logs').where({ action, target_id: targetId });

  it('enforces a permission on every admin endpoint', async () => {
    const { agent: nobody } = await createAdmin(ctx, [PERMISSIONS.VERIFICATION_REVIEW]);
    const member = await registerUser(ctx, { role: 'seeker' });
    const checks = [
      ['get', '/admin/dashboard'],
      ['get', '/admin/users'],
      ['get', `/admin/users/${member.user.id}`],
      ['post', `/admin/users/${member.user.id}/suspend`],
      ['post', `/admin/users/${member.user.id}/reactivate`],
      ['post', `/admin/users/${member.user.id}/delete`],
      ['get', '/admin/bookings'],
      ['get', '/admin/reports'],
      ['post', '/admin/reports/1/resolve'],
      ['get', '/admin/audit-logs'],
    ];
    for (const [method, path] of checks) {
      await nobody[method](api(path)).send({ reason: 'checking' }).expect(403);
      await member.agent[method](api(path)).send({ reason: 'checking' }).expect(403);
      await request(ctx.app)[method](api(path)).expect(401);
    }
  });

  it('lists users with filters and keyset pages', async () => {
    const { agent } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    const a = await registerUser(ctx, { role: 'provider' });
    await registerUser(ctx, { role: 'provider' });
    const page1 = await agent.get(api('/admin/users')).query({ role: 'provider', limit: 1 });
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(1);
    expect(page1.body.data[0].role).toBe('provider');
    expect(page1.body.data[0]).not.toHaveProperty('passwordHash');
    const page2 = await agent
      .get(api('/admin/users'))
      .query({ role: 'provider', limit: 1, cursor: page1.body.meta.nextCursor })
      .expect(200);
    expect(page2.body.data[0].id).not.toBe(page1.body.data[0].id);
    const byEmail = await agent.get(api('/admin/users')).query({ email: a.email }).expect(200);
    expect(byEmail.body.data.map((u) => u.id)).toEqual([a.user.id]);
    await agent.get(api('/admin/users')).query({ email: '%' }).expect(400);
  });

  it('suspends (next request 401, login refused) and reactivates, with audit rows', async () => {
    const { agent: admin } = await createAdmin(ctx, [PERMISSIONS.USERS_MANAGE]);
    const member = await registerUser(ctx, { role: 'seeker' });
    await member.agent.get(api('/auth/me')).expect(200);

    await admin
      .post(api(`/admin/users/${member.user.id}/suspend`))
      .send({})
      .expect(400);
    const suspended = await admin
      .post(api(`/admin/users/${member.user.id}/suspend`))
      .send({ reason: 'Spam messages' })
      .expect(200);
    expect(suspended.body.data.status).toBe('suspended');
    const after = await member.agent.get(api('/auth/me')).expect(401);
    expect(after.body.error.code).toBe('SESSION_REVOKED');
    await member.agent.post(api('/auth/refresh')).expect(401);
    const login = await request(ctx.app)
      .post(api('/auth/login'))
      .send({ email: member.email, password: member.password });
    expect(login.status).toBe(403);
    await admin
      .post(api(`/admin/users/${member.user.id}/suspend`))
      .send({ reason: 'again' })
      .expect(409);

    await admin
      .post(api(`/admin/users/${member.user.id}/reactivate`))
      .send({ reason: 'Appeal accepted' })
      .expect(200);
    const again = await loginAgent(ctx, member.email, member.password);
    await again.get(api('/auth/me')).expect(200);
    expect(await audits('user.suspended', member.user.id)).toHaveLength(1);
    expect(await audits('user.reactivated', member.user.id)).toHaveLength(1);

    const { user: otherAdmin } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    await admin
      .post(api(`/admin/users/${otherAdmin.id}/suspend`))
      .send({ reason: 'not allowed' })
      .expect(404);
  });

  it('a suspended provider disappears from search and their public page', async () => {
    const { agent: admin } = await createAdmin(ctx, [PERMISSIONS.USERS_MANAGE]);
    const setup = await createBooking(ctx);
    const profileId = setup.booking.provider_profile_id;
    await setup.seeker.agent.get(api(`/providers/${profileId}`)).expect(200);
    await admin
      .post(api(`/admin/users/${setup.provider.user.id}/suspend`))
      .send({ reason: 'Investigating' })
      .expect(200);
    await setup.seeker.agent.get(api(`/providers/${profileId}`)).expect(404);
    const search = await setup.seeker.agent
      .get(api('/providers/search'))
      .query({ lat: 28.6139, lng: 77.209, radiusKm: 50 })
      .expect(200);
    expect(search.body.data.map((p) => p.id)).not.toContain(profileId);
  });

  it('soft-deletes: personal data anonymised, bookings kept', async () => {
    const { agent: admin } = await createAdmin(ctx, [PERMISSIONS.USERS_MANAGE]);
    const setup = await createBooking(ctx);
    const seekerId = setup.seeker.user.id;
    const res = await admin
      .post(api(`/admin/users/${seekerId}/delete`))
      .send({ reason: 'User asked to be forgotten' })
      .expect(200);
    expect(res.body.data).toMatchObject({ status: 'deleted', name: 'Deleted user', phone: null });
    expect(res.body.data.email).not.toBe(setup.seeker.email);

    const row = await ctx.db('users').where({ id: seekerId }).first();
    expect(row.deleted_at).toBeTruthy();
    const profile = await ctx.db('seeker_profiles').where({ user_id: seekerId }).first();
    expect(profile).toMatchObject({
      date_of_birth: null,
      address_line1: null,
      emergency_contact_phone: null,
    });
    expect(await ctx.db('bookings').where({ id: setup.booking.id }).first()).toBeTruthy();
    await setup.seeker.agent.get(api('/auth/me')).expect(401);
    await request(ctx.app)
      .post(api('/auth/login'))
      .send({ email: setup.seeker.email, password: setup.seeker.password })
      .expect(401);
    await admin
      .post(api(`/admin/users/${seekerId}/delete`))
      .send({ reason: 'again' })
      .expect(409);
    expect(await audits('user.deleted', seekerId)).toHaveLength(1);

    // The provider still sees the booking, with the anonymised name.
    const booking = await setup.provider.agent.get(setup.url).expect(200);
    expect(booking.body.data.seeker.name).toBe('Deleted');
  });

  it('booking oversight shows minimal fields only', async () => {
    const { agent } = await createAdmin(ctx, [PERMISSIONS.BOOKINGS_READ]);
    const setup = await createBooking(ctx);
    const res = await agent.get(api('/admin/bookings')).query({ limit: 50 }).expect(200);
    const item = res.body.data.find((b) => b.id === setup.booking.id);
    expect(Object.keys(item).sort()).toEqual(
      [
        'bookingNumber',
        'createdAt',
        'endDate',
        'id',
        'paymentStatus',
        'providerId',
        'seekerId',
        'startDate',
        'status',
        'totalAmount',
      ].sort(),
    );
  });

  it('members report each other; admins triage with audit', async () => {
    const setup = await createBooking(ctx);
    const reports = api('/reports');
    const stranger = await registerUser(ctx, { role: 'seeker' });
    const details = 'Was rude on the phone and did not turn up.';

    await setup.seeker.agent.post(reports).send({ reason: 'no_show', details }).expect(400);
    await stranger.agent
      .post(reports)
      .send({ bookingId: setup.booking.id, reason: 'no_show', details })
      .expect(404);
    await setup.seeker.agent
      .post(reports)
      .send({ targetUserId: setup.seeker.user.id, reason: 'other', details })
      .expect(400);
    await setup.seeker.agent
      .post(reports)
      .send({
        bookingId: setup.booking.id,
        targetUserId: stranger.user.id,
        reason: 'other',
        details,
      })
      .expect(400);
    const created = await setup.seeker.agent
      .post(reports)
      .send({ bookingId: setup.booking.id, reason: 'no_show', details })
      .expect(201);
    await setup.seeker.agent
      .post(reports)
      .send({ bookingId: setup.booking.id, reason: 'fraud', details })
      .expect(409);
    const { user: adminUser } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    await setup.seeker.agent
      .post(reports)
      .send({ targetUserId: adminUser.id, reason: 'other', details })
      .expect(404);

    const { agent: admin } = await createAdmin(ctx, [PERMISSIONS.REPORTS_MANAGE]);
    const list = await admin.get(api('/admin/reports')).query({ status: 'open' }).expect(200);
    const item = list.body.data.find((r) => r.id === created.body.data.id);
    expect(item).toMatchObject({
      reason: 'no_show',
      bookingId: setup.booking.id,
      reporter: { id: setup.seeker.user.id },
      target: { id: setup.provider.user.id, role: 'provider' },
    });

    const id = created.body.data.id;
    await admin
      .post(api(`/admin/reports/${id}/resolve`))
      .send({ status: 'reviewing' })
      .expect(200);
    const done = await admin
      .post(api(`/admin/reports/${id}/resolve`))
      .send({ status: 'resolved', note: 'Warned the provider' })
      .expect(200);
    expect(done.body.data).toMatchObject({
      status: 'resolved',
      resolutionNote: 'Warned the provider',
    });
    await admin
      .post(api(`/admin/reports/${id}/resolve`))
      .send({ status: 'dismissed' })
      .expect(409);
    await admin
      .post(api('/admin/reports/999999999/resolve'))
      .send({ status: 'resolved' })
      .expect(404);
    expect(await audits('report.reviewing', id)).toHaveLength(1);
    expect(await audits('report.resolved', id)).toHaveLength(1);
  });

  it('dashboard counts are grouped and cached', async () => {
    const { agent } = await createAdmin(ctx, [PERMISSIONS.ANALYTICS_READ]);
    const first = await agent.get(api('/admin/dashboard')).expect(200);
    expect(first.body.data.users.seeker.active).toBeGreaterThan(0);
    expect(typeof first.body.data.openReports).toBe('number');
    await registerUser(ctx, { role: 'seeker' });
    const second = await agent.get(api('/admin/dashboard')).expect(200);
    expect(second.body.data.generatedAt).toBe(first.body.data.generatedAt);
  });

  it('audit log viewer filters by target', async () => {
    const { agent: manager } = await createAdmin(ctx, [PERMISSIONS.USERS_MANAGE]);
    const { agent: auditor } = await createAdmin(ctx, [PERMISSIONS.AUDIT_READ]);
    const member = await registerUser(ctx, { role: 'provider' });
    await manager
      .post(api(`/admin/users/${member.user.id}/suspend`))
      .send({ reason: 'Check audit' })
      .expect(200);
    const res = await auditor
      .get(api('/admin/audit-logs'))
      .query({ targetType: 'user', targetId: member.user.id })
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      action: 'user.suspended',
      meta: { reason: 'Check audit' },
    });
  });
});
