import request from 'supertest';

let counter = 0;

/** A unique email and phone for each call (tests share one database per file). */
export function uniqueIdentity(prefix = 'user') {
  counter += 1;
  const n = `${Date.now() % 1_000_000}${counter}`.padStart(8, '0').slice(-8);
  return { email: `${prefix}${n}@test.careconnect.dev`, phone: `+9199${n}` };
}

/** The newest OTP code mailed to `email` (console mail driver outbox). */
export function lastOtp(ctx, email) {
  const message = [...ctx.mailer.outbox]
    .reverse()
    .find((m) => m.to === email && (m.template === 'otp' || m.template === 'admin-invite'));
  if (!message) throw new Error(`No OTP mailed to ${email}`);
  return /\b(\d{6})\b/.exec(message.text)[1];
}

/** Value of a cookie from a response's Set-Cookie headers. */
export function cookieValue(res, name) {
  const header = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));
  return header ? decodeURIComponent(header.split(';')[0].slice(name.length + 1)) : undefined;
}

export function cookieHeader(res, name) {
  return (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));
}

/**
 * Registers a seeker or provider through the 3 public steps and returns a signed-in agent.
 * @returns {Promise<{ agent: import('supertest').Agent, user: object, email: string, password: string, phone: string }>}
 */
export async function registerUser(
  ctx,
  { role = 'seeker', name = 'Test User', password = 'passw0rd!' } = {},
) {
  const { email, phone } = uniqueIdentity(role);
  const agent = request.agent(ctx.app);
  await agent.post('/api/v1/auth/register/start').send({ email }).expect(202);
  const code = lastOtp(ctx, email);
  const verify = await agent.post('/api/v1/auth/register/verify').send({ email, code }).expect(200);
  const res = await agent
    .post('/api/v1/auth/register/complete')
    .send({ registrationToken: verify.body.data.registrationToken, name, phone, password, role })
    .expect(201);
  return { agent, user: res.body.data.user, email, password, phone };
}

/** Signs in an existing account and returns an agent holding its cookies. */
export async function loginAgent(ctx, email, password) {
  const agent = request.agent(ctx.app);
  await agent.post('/api/v1/auth/login').send({ email, password }).expect(200);
  return agent;
}

/**
 * Creates an active admin with the given permissions directly through the services and returns a
 * signed-in agent.
 */
export async function createAdmin(
  ctx,
  permissions,
  { name = 'Admin User', password = 'adm1npass' } = {},
) {
  const { hashPassword } = await import('../../src/core/utils/password.js');
  const { email, phone } = uniqueIdentity('admin');
  const user = await ctx.modules.users.service.create({
    email,
    name,
    phone,
    passwordHash: await hashPassword(password, ctx.env.auth.bcryptRounds),
    role: 'admin',
  });
  await ctx.modules.admins.service.repo.replace(user.id, permissions);
  const agent = await loginAgent(ctx, email, password);
  return { agent, user, email, password };
}
