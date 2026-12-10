import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import {
  cookieHeader,
  cookieValue,
  lastOtp,
  loginAgent,
  registerUser,
  uniqueIdentity,
} from '../helpers/auth.js';
import { createAdminDb } from '../helpers/db.js';

describe('sessions: login, refresh rotation, logout, reset', () => {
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

  const api = () => request(ctx.app);
  const refreshWith = (token) =>
    api()
      .post('/api/v1/auth/refresh')
      .set('Cookie', `cc_rt=${encodeURIComponent(token)}`);
  const meWith = (token) =>
    api()
      .get('/api/v1/auth/me')
      .set('Cookie', `cc_at=${encodeURIComponent(token)}`);

  it('login sets HttpOnly SameSite=Lax access and refresh cookies', async () => {
    const { email, password } = await registerUser(ctx);
    const res = await api().post('/api/v1/auth/login').send({ email, password }).expect(200);
    const at = cookieHeader(res, 'cc_at');
    const rt = cookieHeader(res, 'cc_rt');
    expect(at).toMatch(/HttpOnly/);
    expect(at).toMatch(/SameSite=Lax/);
    expect(at).toMatch(/Path=\//);
    expect(rt).toMatch(/HttpOnly/);
    expect(rt).toMatch(/Path=\/api\/v1\/auth/);
    expect(res.body.data.user.email).toBe(email);
    expect(JSON.stringify(res.body)).not.toMatch(/password|token_version/i);
  });

  it('gives the same answer for a wrong email and a wrong password', async () => {
    const { email } = await registerUser(ctx);
    const a = await api().post('/api/v1/auth/login').send({ email, password: 'wrongpass1' });
    const b = await api()
      .post('/api/v1/auth/login')
      .send({ email: uniqueIdentity().email, password: 'wrongpass1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });

  it('rotates the refresh token on every refresh', async () => {
    const { email, password } = await registerUser(ctx);
    const login = await api().post('/api/v1/auth/login').send({ email, password });
    const rt1 = cookieValue(login, 'cc_rt');
    const r1 = await refreshWith(rt1).expect(200);
    const rt2 = cookieValue(r1, 'cc_rt');
    expect(rt2).toBeTruthy();
    expect(rt2).not.toBe(rt1);
    await meWith(cookieValue(r1, 'cc_at')).expect(200);
    const rows = await admin('refresh_tokens').where({ user_id: login.body.data.user.id });
    const rotated = rows.filter((r) => r.revoked_at && r.replaced_by_hash);
    expect(rotated).toHaveLength(1);
    const family = rows.filter((r) => r.family_id === rotated[0].family_id);
    expect(family).toHaveLength(2);
    await refreshWith(rt2).expect(200);
  });

  it('revokes the whole family when a rotated token is reused', async () => {
    const { email, password } = await registerUser(ctx);
    const login = await api().post('/api/v1/auth/login').send({ email, password });
    const rt1 = cookieValue(login, 'cc_rt');
    const r1 = await refreshWith(rt1).expect(200);
    const rt2 = cookieValue(r1, 'cc_rt');
    const at2 = cookieValue(r1, 'cc_at');
    const other = await api().post('/api/v1/auth/login').send({ email, password });

    const reuse = await refreshWith(rt1);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_REUSED');
    // The attacker's and the victim's newer tokens are dead, on every device.
    expect((await refreshWith(rt2)).status).toBe(401);
    expect((await refreshWith(cookieValue(other, 'cc_rt'))).status).toBe(401);
    expect((await meWith(at2)).status).toBe(401);
  });

  it('logout revokes the refresh token and clears the cookies', async () => {
    const { email, password } = await registerUser(ctx);
    const login = await api().post('/api/v1/auth/login').send({ email, password });
    const rt = cookieValue(login, 'cc_rt');
    const out = await api()
      .post('/api/v1/auth/logout')
      .set('Cookie', `cc_rt=${encodeURIComponent(rt)}`)
      .expect(204);
    expect(cookieHeader(out, 'cc_at')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cookieHeader(out, 'cc_rt')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await refreshWith(rt)).status).toBe(401);
  });

  it('logout-all ends every session', async () => {
    const { agent, email, password } = await registerUser(ctx);
    const other = await loginAgent(ctx, email, password);
    await agent.post('/api/v1/auth/logout-all').expect(204);
    expect((await other.get('/api/v1/auth/me')).status).toBe(401);
    expect((await other.post('/api/v1/auth/refresh')).status).toBe(401);
  });

  it('password reset needs the emailed code and revokes old sessions', async () => {
    const { email, password } = await registerUser(ctx);
    const login = await api().post('/api/v1/auth/login').send({ email, password });
    const oldRt = cookieValue(login, 'cc_rt');

    // No code: the old D1 account takeover is gone.
    const noCode = await api()
      .post('/api/v1/auth/password/reset')
      .send({ email, code: '123456', newPassword: 'newpassw0rd' });
    expect(noCode.status).toBe(400);

    await api().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    const code = lastOtp(ctx, email);
    await api()
      .post('/api/v1/auth/password/reset')
      .send({ email, code, newPassword: 'newpassw0rd' })
      .expect(204);

    expect((await refreshWith(oldRt)).status).toBe(401);
    expect((await meWith(cookieValue(login, 'cc_at'))).status).toBe(401);
    await api().post('/api/v1/auth/login').send({ email, password }).expect(401);
    await api().post('/api/v1/auth/login').send({ email, password: 'newpassw0rd' }).expect(200);
  });

  it('forgot-password answers identically for known and unknown emails', async () => {
    const { email } = await registerUser(ctx);
    const a = await api().post('/api/v1/auth/password/forgot').send({ email });
    const b = await api()
      .post('/api/v1/auth/password/forgot')
      .send({ email: uniqueIdentity().email });
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    expect(a.body).toEqual(b.body);
  });

  it('a suspended user gets 401 on the next request and cannot sign in', async () => {
    const { agent, user, email, password } = await registerUser(ctx);
    await agent.get('/api/v1/auth/me').expect(200);
    await ctx.modules.users.service.setStatus(user.id, 'suspended');
    const res = await agent.get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_REVOKED');
    expect((await agent.post('/api/v1/auth/refresh')).status).toBe(401);
    const login = await api().post('/api/v1/auth/login').send({ email, password });
    expect(login.status).toBe(403);
  });

  it('changes the password with the current one and keeps this device signed in', async () => {
    const { agent, email, password } = await registerUser(ctx);
    const other = await loginAgent(ctx, email, password);
    await agent
      .post('/api/v1/users/me/password')
      .send({ currentPassword: 'nope1234', newPassword: 'another1pass' })
      .expect(400);
    await agent
      .post('/api/v1/users/me/password')
      .send({ currentPassword: password, newPassword: 'another1pass' })
      .expect(204);
    await agent.get('/api/v1/auth/me').expect(200);
    expect((await other.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('updates name and phone through PATCH /users/me', async () => {
    const { agent } = await registerUser(ctx);
    const res = await agent.patch('/api/v1/users/me').send({ name: 'New Name' }).expect(200);
    expect(res.body.data.name).toBe('New Name');
    await agent.patch('/api/v1/users/me').send({}).expect(400);
    await api().patch('/api/v1/users/me').send({ name: 'X Y' }).expect(401);
  });

  it('purgeExpired removes used codes and long-expired refresh tokens', async () => {
    const { user } = await registerUser(ctx);
    const old = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await admin('otp_codes').update({ last_sent_at: old });
    await admin('refresh_tokens').where({ user_id: user.id }).update({ expires_at: old });
    const outcome = await ctx.scheduler.runNow('purgeExpired');
    expect(outcome.ran).toBe(true);
    expect(outcome.result.otp_codes).toBeGreaterThan(0);
    expect(outcome.result.refresh_tokens).toBeGreaterThan(0);
    expect(await admin('refresh_tokens').where({ user_id: user.id })).toHaveLength(0);
  });
});

describe('auth rate limits', () => {
  let ctx;
  beforeAll(() => {
    ctx = buildTestApp({ envOverrides: { RATE_LIMIT_AUTH_PER_MIN: '3' } });
  });
  afterAll(() => ctx.close());

  it('limits auth routes per IP', async () => {
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      const res = await request(ctx.app)
        .post('/api/v1/auth/login')
        .send({ email: uniqueIdentity().email, password: 'x' });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429]);
  });
});
