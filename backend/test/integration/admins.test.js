import { ALL_PERMISSIONS, PERMISSIONS } from '@careconnect/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin, lastOtp, registerUser, uniqueIdentity } from '../helpers/auth.js';
import { createAdminDb } from '../helpers/db.js';

describe('RBAC, admin invites and audit', () => {
  let ctx;
  let admin;
  beforeAll(() => {
    ctx = buildTestApp();
    admin = createAdminDb();
  });
  afterAll(async () => {
    await admin.destroy();
    await ctx.close();
  });

  const audits = (action, targetId) =>
    admin('audit_logs').where({ action, target_type: 'user', target_id: targetId });

  it('blocks unauthenticated users, seekers and admins without admins.manage', async () => {
    await request(ctx.app).get('/api/v1/admin/admins').expect(401);
    const { agent: seeker } = await registerUser(ctx);
    const res = await seeker.get('/api/v1/admin/admins');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    const { agent: reviewer } = await createAdmin(ctx, [PERMISSIONS.VERIFICATION_REVIEW]);
    await reviewer.get('/api/v1/admin/admins').expect(403);
    await reviewer
      .post('/api/v1/admin/admins')
      .send({ email: uniqueIdentity().email, name: 'X Y', permissions: ['users.read'] })
      .expect(403);
  });

  it('invites an admin who finishes with the emailed code, and audits it', async () => {
    const { agent: root, user: rootUser } = await createAdmin(ctx, [...ALL_PERMISSIONS]);
    const { email, phone } = uniqueIdentity('invitee');
    const res = await root
      .post('/api/v1/admin/admins')
      .send({ email, name: 'Invited Admin', permissions: ['verification.review', 'users.read'] })
      .expect(201);
    const inviteeId = res.body.data.id;
    expect(res.body.data).toMatchObject({
      pending: true,
      permissions: ['verification.review', 'users.read'],
    });
    const [row] = await audits('admin.created', inviteeId);
    expect(row).toMatchObject({ actor_id: rootUser.id, actor_role: 'admin' });

    // The invitee cannot sign in before accepting.
    await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'whatever1' })
      .expect(401);

    const agent = request.agent(ctx.app);
    const code = lastOtp(ctx, email);
    // The invite code is not a public registration code.
    await agent.post('/api/v1/auth/register/verify').send({ email, code }).expect(400);
    const verify = await agent
      .post('/api/v1/auth/register/verify')
      .send({ email, code, purpose: 'admin_invite' })
      .expect(200);
    const done = await agent
      .post('/api/v1/auth/register/complete')
      .send({
        registrationToken: verify.body.data.registrationToken,
        name: 'Invited Admin',
        phone,
        password: 'invit3dpass',
      })
      .expect(201);
    expect(done.body.data.user).toMatchObject({ role: 'admin' });
    expect(done.body.data.user.permissions.sort()).toEqual(['users.read', 'verification.review']);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.data.user.permissions.sort()).toEqual(['users.read', 'verification.review']);
    // Least privilege: no admins.manage.
    await agent.get('/api/v1/admin/admins').expect(403);
  });

  it('refuses to invite an email that already has an account', async () => {
    const { agent: root } = await createAdmin(ctx, [PERMISSIONS.ADMINS_MANAGE]);
    const { email } = await registerUser(ctx);
    const res = await root
      .post('/api/v1/admin/admins')
      .send({ email, name: 'Some One', permissions: ['users.read'] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
    await root
      .post('/api/v1/admin/admins')
      .send({ email: uniqueIdentity().email, name: 'X Y', permissions: ['nope'] })
      .expect(400);
  });

  it('updates permissions, audits the change and refreshes the target token', async () => {
    const { agent: root } = await createAdmin(ctx, [PERMISSIONS.ADMINS_MANAGE]);
    const { agent: target, user } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    await target.get('/api/v1/auth/me').expect(200);
    const res = await root
      .patch(`/api/v1/admin/admins/${user.id}/permissions`)
      .send({ permissions: ['reports.manage', 'reports.manage'] })
      .expect(200);
    expect(res.body.data.permissions).toEqual(['reports.manage']);
    const [row] = await audits('admin.permissions.updated', user.id);
    expect(JSON.parse(JSON.stringify(row.meta))).toEqual({
      before: ['users.read'],
      after: ['reports.manage'],
    });

    // The old access token is retired; a refresh carries the new permissions.
    expect((await target.get('/api/v1/auth/me')).status).toBe(401);
    const refreshed = await target.post('/api/v1/auth/refresh').expect(200);
    expect(refreshed.body.data.user.permissions).toEqual(['reports.manage']);
    await target.get('/api/v1/auth/me').expect(200);
  });

  it('a non-admin target is 404, a seeker id cannot become an admin', async () => {
    const { agent: root } = await createAdmin(ctx, [PERMISSIONS.ADMINS_MANAGE]);
    const { user: seeker } = await registerUser(ctx);
    await root
      .patch(`/api/v1/admin/admins/${seeker.id}/permissions`)
      .send({ permissions: ['users.read'] })
      .expect(404);
  });

  it('the last admin holding admins.manage cannot remove it from themselves', async () => {
    await admin('admin_permissions').where({ permission: 'admins.manage' }).del();
    const { agent: last, user } = await createAdmin(ctx, [PERMISSIONS.ADMINS_MANAGE]);
    const res = await last
      .patch(`/api/v1/admin/admins/${user.id}/permissions`)
      .send({ permissions: ['users.read'] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAST_ADMIN_MANAGER');

    // With a second manager it is allowed.
    await createAdmin(ctx, [PERMISSIONS.ADMINS_MANAGE]);
    await last
      .patch(`/api/v1/admin/admins/${user.id}/permissions`)
      .send({ permissions: ['users.read'] })
      .expect(200);
  });
});
