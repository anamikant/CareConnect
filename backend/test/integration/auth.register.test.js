import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAdminDb } from '../helpers/db.js';
import { buildTestApp } from '../helpers/app.js';
import { lastOtp, registerUser, uniqueIdentity } from '../helpers/auth.js';

describe('registration (email → OTP → details)', () => {
  let ctx;
  let admin;
  const events = [];
  beforeAll(() => {
    ctx = buildTestApp();
    admin = createAdminDb();
    ctx.eventBus.onAny((event, payload) => events.push({ event, payload }));
  });
  afterAll(async () => {
    await admin.destroy();
    await ctx.close();
  });

  const api = () => request(ctx.app);

  it('registers in 3 steps, signs the user in and emits user.registered', async () => {
    const { agent, user, email } = await registerUser(ctx, { role: 'provider', name: 'Asha Rao' });
    expect(user).toMatchObject({ email, name: 'Asha Rao', role: 'provider', status: 'active' });
    expect(user).not.toHaveProperty('password_hash');
    expect(user.emailVerifiedAt).toBeTruthy();
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body.data.user.id).toBe(user.id);
    await new Promise((r) => setTimeout(r, 10));
    expect(events).toContainEqual({
      event: 'user.registered',
      payload: { userId: user.id, role: 'provider' },
    });
    const [row] = await admin('otp_codes').where({ email, purpose: 'register' });
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.consumed_at).toBeTruthy();
  });

  it('locks the code after 5 wrong attempts', async () => {
    const { email } = uniqueIdentity();
    await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
    const code = lastOtp(ctx, email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const res = await api().post('/api/v1/auth/register/verify').send({ email, code: wrong });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('OTP_INVALID');
    }
    const locked = await api().post('/api/v1/auth/register/verify').send({ email, code });
    expect(locked.status).toBe(400);
    expect(locked.body.error.code).toBe('OTP_INVALID');
  });

  it('enforces the resend cooldown', async () => {
    const { email } = uniqueIdentity();
    await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
    const again = await api().post('/api/v1/auth/register/start').send({ email });
    expect(again.status).toBe(429);
    expect(again.body.error.code).toBe('OTP_COOLDOWN');
    expect(again.body.error.details.retryAfterSeconds).toBeGreaterThan(0);

    // After the cooldown a new code replaces the old one.
    await admin('otp_codes')
      .where({ email })
      .update({ last_sent_at: new Date(Date.now() - 61_000) });
    const first = lastOtp(ctx, email);
    await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
    expect(ctx.mailer.outbox.filter((m) => m.to === email)).toHaveLength(2);
    const second = lastOtp(ctx, email);
    if (first !== second) {
      await api().post('/api/v1/auth/register/verify').send({ email, code: first }).expect(400);
    }
    await api().post('/api/v1/auth/register/verify').send({ email, code: second }).expect(200);
  });

  it('caps sends at 5 per hour per email', async () => {
    const { email } = uniqueIdentity();
    for (let i = 0; i < 5; i += 1) {
      await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
      await admin('otp_codes')
        .where({ email })
        .update({ last_sent_at: new Date(Date.now() - 61_000) });
    }
    const res = await api().post('/api/v1/auth/register/start').send({ email });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('OTP_SEND_LIMIT');
  });

  it('rejects an expired code', async () => {
    const { email } = uniqueIdentity();
    await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
    const code = lastOtp(ctx, email);
    await admin('otp_codes')
      .where({ email })
      .update({ expires_at: new Date(Date.now() - 1000) });
    const res = await api().post('/api/v1/auth/register/verify').send({ email, code });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OTP_INVALID');
  });

  async function tokenFor(email) {
    await api().post('/api/v1/auth/register/start').send({ email }).expect(202);
    const res = await api()
      .post('/api/v1/auth/register/verify')
      .send({ email, code: lastOtp(ctx, email) })
      .expect(200);
    return res.body.data.registrationToken;
  }

  it('refuses role=admin with 400 (no public admin sign-up)', async () => {
    const { email, phone } = uniqueIdentity();
    const registrationToken = await tokenFor(email);
    const res = await api()
      .post('/api/v1/auth/register/complete')
      .send({ registrationToken, name: 'Mallory', phone, password: 'passw0rd!', role: 'admin' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await admin('users').where({ email }).first()).toBeUndefined();
  });

  it('returns 409 for a duplicate email at complete', async () => {
    const { email, phone } = uniqueIdentity();
    const registrationToken = await tokenFor(email);
    const body = { registrationToken, name: 'Dup', phone, password: 'passw0rd!', role: 'seeker' };
    await api().post('/api/v1/auth/register/complete').send(body).expect(201);
    const res = await api()
      .post('/api/v1/auth/register/complete')
      .send({ ...body, phone: uniqueIdentity().phone });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('rejects a forged or expired registration token', async () => {
    const res = await api().post('/api/v1/auth/register/complete').send({
      registrationToken: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4QHkueiJ9.invalidsignatureinvalid',
      name: 'Eve',
      phone: uniqueIdentity().phone,
      password: 'passw0rd!',
      role: 'seeker',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REGISTRATION_TOKEN_INVALID');
  });

  it('answers register/start identically for known and unknown emails', async () => {
    const { email } = await registerUser(ctx);
    await admin('otp_codes')
      .where({ email })
      .update({ last_sent_at: new Date(Date.now() - 61_000) });
    const unknown = uniqueIdentity().email;
    const a = await api().post('/api/v1/auth/register/start').send({ email });
    const b = await api().post('/api/v1/auth/register/start').send({ email: unknown });
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    expect(a.body).toEqual(b.body);
    // The existing account gets an "account exists" email and no usable code.
    const mail = ctx.mailer.outbox.filter((m) => m.to === email).pop();
    expect(mail.template).toBe('account-exists');
    // Cooldown applies the same way to both.
    expect((await api().post('/api/v1/auth/register/start').send({ email })).status).toBe(429);
    expect((await api().post('/api/v1/auth/register/start').send({ email: unknown })).status).toBe(
      429,
    );
  });
});
