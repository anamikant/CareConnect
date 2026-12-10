import { PERMISSIONS, VERIFICATION_CONSENT } from '@careconnect/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin, registerUser } from '../helpers/auth.js';
import { createAdminDb } from '../helpers/db.js';
import { EXE, PDF, PNG } from '../helpers/files.js';
import { completeProvider, seekerProfilePayload } from '../helpers/profiles.js';

const fakeFace = {
  driver: 'fake',
  enabled: true,
  compare: async () => ({ similarity: 87.25 }),
  close: async () => {},
};

function submit(
  agent,
  { documentType = 'pan', maskedAadhaar, document = PNG, consent = 'true' } = {},
) {
  const req = agent
    .post('/api/v1/verification')
    .field('documentType', documentType)
    .field('consent', consent)
    .field('consentVersion', VERIFICATION_CONSENT.version);
  if (maskedAadhaar !== undefined) req.field('maskedAadhaar', maskedAadhaar);
  return req
    .attach('document', document, { filename: document === PDF ? 'doc.pdf' : 'doc.png' })
    .attach('livePhoto', PNG, { filename: 'me.png' });
}

async function waitFor(check, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('condition not met');
}

describe('verification backend', () => {
  let ctx;
  let db;
  let reviewer;
  beforeAll(async () => {
    ctx = buildTestApp({ infra: { face: fakeFace } });
    db = createAdminDb();
    ({ agent: reviewer } = await createAdmin(ctx, [PERMISSIONS.VERIFICATION_REVIEW]));
  });
  afterAll(async () => {
    await db.destroy();
    await ctx.close();
  });

  async function seeker() {
    const account = await registerUser(ctx, { role: 'seeker' });
    await account.agent.put('/api/v1/seekers/me/profile').send(seekerProfilePayload()).expect(200);
    return account;
  }

  it('requires a complete profile, consent and valid files', async () => {
    const { agent } = await registerUser(ctx, { role: 'seeker' });
    const incomplete = await submit(agent).expect(409);
    expect(incomplete.body.error.code).toBe('PROFILE_INCOMPLETE');

    await agent.put('/api/v1/seekers/me/profile').send(seekerProfilePayload()).expect(200);
    const noConsent = await submit(agent, { consent: 'false' }).expect(400);
    expect(noConsent.body.error.details.map((d) => d.path)).toContain('body.consent');

    const fullAadhaar = await submit(agent, {
      documentType: 'aadhaar_masked',
      maskedAadhaar: '1234 5678 9012',
    }).expect(400);
    expect(fullAadhaar.body.error.details[0].message).toMatch(/Never enter the full Aadhaar/);

    await agent
      .post('/api/v1/verification')
      .field('documentType', 'pan')
      .field('consent', 'true')
      .field('consentVersion', VERIFICATION_CONSENT.version)
      .attach('document', EXE, { filename: 'doc.png', contentType: 'image/png' })
      .attach('livePhoto', PNG, { filename: 'me.png' })
      .expect(400);
    expect(await db('verifications').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });

  it('stores a submission, runs the advisory face match and blocks a second pending one', async () => {
    const { agent, user } = await seeker();
    const res = await submit(agent, {
      documentType: 'aadhaar_masked',
      maskedAadhaar: 'xxxx xxxx 4321',
    }).expect(201);
    expect(res.body.data).toMatchObject({ status: 'pending', documentType: 'aadhaar_masked' });

    const row = await waitFor(async () => {
      const found = await db('verifications').where({ id: res.body.data.id }).first();
      return found.face_match_checked_at ? found : null;
    });
    expect(row).toMatchObject({
      masked_aadhaar: 'XXXX XXXX 4321',
      consent_version: VERIFICATION_CONSENT.version,
    });
    expect(Number(row.face_match_similarity)).toBe(87.25);
    expect(row.document_key).toMatch(new RegExp(`^verification/${user.id}/`));

    const again = await submit(agent).expect(409);
    expect(again.body.error.code).toBe('VERIFICATION_PENDING');
    expect(
      await db('verifications').where({ user_id: user.id }).count({ n: '*' }).first(),
    ).toMatchObject({ n: 1 });

    const me = await agent.get('/api/v1/verification/me').expect(200);
    expect(me.body.data).toMatchObject({ status: 'pending', canSubmit: false });
    expect(me.body.data.consent.version).toBe(VERIFICATION_CONSENT.version);
  });

  it('a face match failure is recorded and does not block the submission', async () => {
    const { agent } = await seeker();
    const res = await submit(agent, { document: PDF }).expect(201);
    const row = await waitFor(async () => {
      const found = await db('verifications').where({ id: res.body.data.id }).first();
      return found.face_match_checked_at ? found : null;
    });
    expect(row.face_match_similarity).toBeNull();
    expect(row.face_match_error).toMatch(/not a JPEG or PNG/);
    expect(row.status).toBe('pending');
  });

  it('only reviewers with verification.review reach the admin endpoints', async () => {
    const { agent: other } = await createAdmin(ctx, [PERMISSIONS.USERS_READ]);
    await other.get('/api/v1/admin/verifications').expect(403);
    const { agent: member } = await seeker();
    await member.get('/api/v1/admin/verifications').expect(403);
    await request(ctx.app).get('/api/v1/admin/verifications').expect(401);
  });

  it('queue, audited file view, approval of a provider and rejection then resubmission', async () => {
    const provider = await registerUser(ctx, { role: 'provider' });
    await completeProvider(provider.agent);
    const submitted = await submit(provider.agent).expect(201);
    const id = submitted.body.data.id;

    const queue = await reviewer
      .get('/api/v1/admin/verifications?status=pending&limit=50')
      .expect(200);
    const entry = queue.body.data.find((item) => item.id === id);
    expect(entry).toMatchObject({ role: 'provider', name: 'Test User', status: 'pending' });

    const detail = await reviewer.get(`/api/v1/admin/verifications/${id}`).expect(200);
    expect(detail.body.data).toMatchObject({
      faceMatch: { advisory: true },
      previousSubmissions: 0,
    });
    expect(detail.body.data.files).toMatchObject({ document: true, livePhoto: true });

    const file = await reviewer.get(`/api/v1/admin/verifications/${id}/files/document`).expect(200);
    expect(file.body.data.expiresInSeconds).toBe(300);
    await request(ctx.app).get(file.body.data.url).expect(200);
    const logs = await db('audit_logs').where({
      action: 'verification.document.viewed',
      target_id: id,
    });
    expect(logs).toHaveLength(1);

    await reviewer
      .post(`/api/v1/admin/verifications/${id}/decision`)
      .send({ decision: 'rejected' })
      .expect(400);
    await reviewer
      .post(`/api/v1/admin/verifications/${id}/decision`)
      .send({ decision: 'approved' })
      .expect(200);
    const again = await reviewer
      .post(`/api/v1/admin/verifications/${id}/decision`)
      .send({ decision: 'rejected', reason: 'late' })
      .expect(409);
    expect(again.body.error.code).toBe('ALREADY_DECIDED');

    const profile = await provider.agent.get('/api/v1/providers/me/profile').expect(200);
    expect(profile.body.data.verificationStatus).toBe('approved');
    const expires = new Date(profile.body.data.verificationExpiresAt).getTime();
    expect(expires - Date.now()).toBeGreaterThan(364 * 24 * 3600 * 1000);
    await submit(provider.agent).expect(409);

    // A rejected seeker can submit again.
    const { agent } = await seeker();
    const first = await submit(agent).expect(201);
    await reviewer
      .post(`/api/v1/admin/verifications/${first.body.data.id}/decision`)
      .send({ decision: 'rejected', reason: 'The document photo is blurred' })
      .expect(200);
    const me = await agent.get('/api/v1/verification/me').expect(200);
    expect(me.body.data).toMatchObject({
      status: 'rejected',
      canSubmit: true,
      latest: { decisionReason: 'The document photo is blurred' },
    });
    await submit(agent).expect(201);
    expect(ctx.mailer.outbox.some((m) => m.template === 'verification-decision')).toBe(true);
  });

  it('retention deletes files after the decision and keeps the record', async () => {
    const { agent } = await seeker();
    const res = await submit(agent).expect(201);
    const id = res.body.data.id;
    await reviewer
      .post(`/api/v1/admin/verifications/${id}/decision`)
      .send({ decision: 'approved' })
      .expect(200);
    const before = await db('verifications').where({ id }).first();
    expect(await ctx.storage.get(before.document_key)).not.toBeNull();

    await db('verifications')
      .where({ id })
      .update({ files_purge_after: new Date(Date.now() - 1000) });
    const outcome = await ctx.scheduler.runNow('verificationRetention');
    expect(outcome.ran).toBe(true);

    const after = await db('verifications').where({ id }).first();
    expect(after).toMatchObject({ status: 'approved', document_key: null, live_photo_key: null });
    expect(after.files_purged_at).not.toBeNull();
    expect(await ctx.storage.get(before.document_key)).toBeNull();
    expect(await ctx.storage.get(before.live_photo_key)).toBeNull();
    const gone = await reviewer
      .get(`/api/v1/admin/verifications/${id}/files/livePhoto`)
      .expect(404);
    expect(gone.body.error.code).toBe('FILES_PURGED');
  });
});
