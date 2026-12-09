import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { createAdminDb } from '../helpers/db.js';
import { EXE, PNG } from '../helpers/files.js';
import { LONDON, MUMBAI } from '../helpers/geo.js';
import {
  completeProvider,
  providerProfilePayload,
  seekerProfilePayload,
  WEEKDAY_SLOTS,
} from '../helpers/profiles.js';

describe('profiles backend', () => {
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

  it('seeker profile: empty, partial (incomplete), then complete', async () => {
    const { agent } = await registerUser(ctx, { role: 'seeker' });
    const empty = await agent.get('/api/v1/seekers/me/profile').expect(200);
    expect(empty.body.data).toMatchObject({ exists: false, isComplete: false });

    const partial = await agent
      .put('/api/v1/seekers/me/profile')
      .send({ dateOfBirth: '1980-04-12', careLevel: 'high' })
      .expect(200);
    expect(partial.body.data.isComplete).toBe(false);
    expect(partial.body.data.missingFields).toContain('needsDescription');
    expect(partial.body.data.completedAt).toBeNull();

    const full = await agent
      .put('/api/v1/seekers/me/profile')
      .send(seekerProfilePayload())
      .expect(200);
    expect(full.body.data).toMatchObject({
      isComplete: true,
      missingFields: [],
      careLevel: 'moderate',
      latitude: 28.6139,
      longitude: 77.209,
      emergencyContact: { name: 'Ravi Kumar', relation: 'Brother', phone: '+919811111111' },
      assistanceTypes: ['mobility', 'meals', 'medication'],
      dateOfBirth: '1980-04-12',
    });
    expect(full.body.data.completedAt).toBeTruthy();

    // Partial updates keep the other fields.
    const again = await agent
      .put('/api/v1/seekers/me/profile')
      .send({ occupation: 'Retired' })
      .expect(200);
    expect(again.body.data).toMatchObject({
      occupation: 'Retired',
      careLevel: 'moderate',
      isComplete: true,
    });
  });

  it('validates input: minors, bad coordinates, unknown codes', async () => {
    const { agent } = await registerUser(ctx, { role: 'seeker' });
    await agent.put('/api/v1/seekers/me/profile').send({ dateOfBirth: '2015-01-01' }).expect(400);
    await agent.put('/api/v1/seekers/me/profile').send({ latitude: 28.6 }).expect(400);
    await agent
      .put('/api/v1/seekers/me/profile')
      .send({ assistanceTypes: ['flying'] })
      .expect(400);
    const out = await agent
      .put('/api/v1/seekers/me/profile')
      .send({ latitude: LONDON.lat, longitude: LONDON.lng });
    expect(out.status).toBe(400);
    expect(out.body.error.code).toBe('LOCATION_OUT_OF_BOUNDS');
  });

  it('provider profile with child rows, spatial location and availability', async () => {
    const { agent, user } = await registerUser(ctx, { role: 'provider', name: 'Neha Sharma' });
    const saved = await agent
      .put('/api/v1/providers/me/profile')
      .send(providerProfilePayload({}, MUMBAI))
      .expect(200);
    expect(saved.body.data).toMatchObject({
      name: 'Neha Sharma',
      isComplete: false,
      missingFields: ['availability'],
      specializations: ['elderly_care', 'nursing'],
      languages: ['en', 'hi'],
      hourlyRate: 45000,
      latitude: MUMBAI.lat,
      longitude: MUMBAI.lng,
      verificationStatus: 'unsubmitted',
      rating: { average: null, count: 0 },
    });

    const withSlots = await agent
      .put('/api/v1/providers/me/availability')
      .send({ slots: WEEKDAY_SLOTS })
      .expect(200);
    expect(withSlots.body.data.isComplete).toBe(true);
    expect(withSlots.body.data.availability[0]).toEqual({
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '17:00',
    });

    const [point] = await admin('provider_locations')
      .where({ provider_profile_id: saved.body.data.id })
      .select(
        admin.raw(
          'ST_Latitude(location) AS lat, ST_Longitude(location) AS lng, ST_SRID(location) AS srid',
        ),
      );
    expect(point).toMatchObject({ lat: MUMBAI.lat, lng: MUMBAI.lng, srid: 4326 });

    await new Promise((r) => setTimeout(r, 10));
    expect(events).toContainEqual({
      event: 'providerProfile.updated',
      payload: { profileId: saved.body.data.id, userId: user.id },
    });
  });

  it('saving a profile twice leaves no duplicate rows', async () => {
    const { agent, user } = await registerUser(ctx, { role: 'provider' });
    await completeProvider(agent);
    const second = await completeProvider(agent, { specializations: ['dementia_care'] });
    expect(second.specializations).toEqual(['dementia_care']);
    expect(await admin('provider_profiles').where({ user_id: user.id })).toHaveLength(1);
    const profileId = second.id;
    expect(
      await admin('provider_specializations').where({ provider_profile_id: profileId }),
    ).toHaveLength(1);
    expect(
      await admin('provider_languages').where({ provider_profile_id: profileId }),
    ).toHaveLength(2);
    expect(
      await admin('provider_availability_slots').where({ provider_profile_id: profileId }),
    ).toHaveLength(5);
    expect(
      await admin('provider_locations').where({ provider_profile_id: profileId }),
    ).toHaveLength(1);
  });

  it('keeps each role out of the other role’s profile', async () => {
    const { agent: seeker } = await registerUser(ctx, { role: 'seeker' });
    const { agent: provider } = await registerUser(ctx, { role: 'provider' });
    await seeker.get('/api/v1/providers/me/profile').expect(403);
    await seeker
      .put('/api/v1/providers/me/profile')
      .send({ headline: 'Hacked headline' })
      .expect(403);
    await seeker.put('/api/v1/providers/me/availability').send({ slots: [] }).expect(403);
    await provider.get('/api/v1/seekers/me/profile').expect(403);
    await provider.put('/api/v1/seekers/me/profile').send({ careLevel: 'high' }).expect(403);
    await request(ctx.app).get('/api/v1/seekers/me/profile').expect(401);
  });

  it('uploads a profile photo by magic bytes and returns a signed URL', async () => {
    const { agent, user } = await registerUser(ctx, { role: 'provider' });
    const bad = await agent
      .post('/api/v1/files/profile-photo')
      .attach('photo', EXE, { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(bad.status).toBe(400);

    const first = await agent
      .post('/api/v1/files/profile-photo')
      .attach('photo', PNG, { filename: 'me.png' })
      .expect(200);
    expect(first.body.data.photoUrl).toMatch(/^\/api\/v1\/files\/signed\//);
    const image = await request(ctx.app).get(first.body.data.photoUrl).expect(200);
    expect(image.headers['content-type']).toBe('image/png');

    const { photo_key: firstKey } = await admin('provider_profiles')
      .where({ user_id: user.id })
      .first();
    expect(firstKey).toMatch(new RegExp(`^profile-photos/${user.id}/[0-9a-f-]{36}\\.png$`));
    const profile = await agent.get('/api/v1/providers/me/profile').expect(200);
    expect(profile.body.data.photoUrl).toMatch(/^\/api\/v1\/files\/signed\//);

    // A new photo replaces the old object.
    await agent
      .post('/api/v1/files/profile-photo')
      .attach('photo', PNG, { filename: 'new.png' })
      .expect(200);
    expect(await ctx.storage.get(firstKey)).toBeNull();

    // Seekers upload to their own profile the same way.
    const { agent: seekerAgent } = await registerUser(ctx, { role: 'seeker' });
    await seekerAgent
      .post('/api/v1/files/profile-photo')
      .attach('photo', PNG, { filename: 'a.png' })
      .expect(200);
  });

  it('geo endpoints report a disabled geocoder', async () => {
    const { agent } = await registerUser(ctx);
    const res = await agent
      .get('/api/v1/geo/geocode')
      .query({ address: 'Connaught Place' })
      .expect(200);
    expect(res.body).toEqual({ data: null, meta: { enabled: false } });
    await agent.get('/api/v1/geo/reverse').query({ lat: 'x', lng: 1 }).expect(400);
  });
});

describe('server-side geocoding', () => {
  let ctx;
  beforeAll(() => {
    const geocoder = {
      driver: 'fake',
      enabled: true,
      geocode: async (address) =>
        address.includes('Bandra') ? { lat: 19.0596, lng: 72.8295 } : { lat: 51.5, lng: -0.12 },
      reverse: async () => null,
      close: async () => {},
    };
    ctx = buildTestApp({ infra: { geocoder } });
  });
  afterAll(() => ctx.close());

  it('geocodes an address sent without coordinates and checks the bounds', async () => {
    const { agent } = await registerUser(ctx, { role: 'provider' });
    const payload = providerProfilePayload({
      addressLine1: '1 Hill Road, Bandra',
      city: 'Mumbai',
      state: 'Maharashtra',
      latitude: null,
      longitude: null,
    });
    const res = await agent.put('/api/v1/providers/me/profile').send(payload).expect(200);
    expect(res.body.data).toMatchObject({ latitude: 19.0596, longitude: 72.8295 });

    const abroad = await agent
      .put('/api/v1/providers/me/profile')
      .send({ addressLine1: '10 Downing Street', city: 'London' });
    expect(abroad.status).toBe(400);
    expect(abroad.body.error.code).toBe('LOCATION_OUT_OF_BOUNDS');
  });
});
