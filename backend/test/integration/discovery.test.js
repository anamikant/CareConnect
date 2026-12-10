import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registerUser } from '../helpers/auth.js';
import { createAdminDb } from '../helpers/db.js';
import { completeProvider } from '../helpers/profiles.js';

/** Point `km` kilometres due north of `from`. */
const north = (from, km) => ({ lat: from.lat + km / 111.19, lng: from.lng });
const BENGALURU = { lat: 12.97, lng: 77.59 };
const KOLKATA = { lat: 22.57, lng: 88.36 };
const CHENNAI = { lat: 13.08, lng: 80.27 };
const PUNE = { lat: 18.52, lng: 73.86 };
const JAIPUR = { lat: 26.91, lng: 75.79 };

describe('discovery backend', () => {
  let ctx;
  let db;
  let seeker;
  beforeAll(async () => {
    ctx = buildTestApp();
    db = createAdminDb();
    ({ agent: seeker } = await registerUser(ctx, { role: 'seeker' }));
  });
  afterAll(async () => {
    await db.destroy();
    await ctx.close();
  });

  async function provider(point, overrides = {}, { approve = true } = {}) {
    const account = await registerUser(ctx, { role: 'provider', name: 'Search Provider' });
    const profile = await completeProvider(account.agent, overrides, point);
    if (approve) {
      await ctx.modules.providerProfiles.service.setVerification(account.user.id, {
        status: 'approved',
        expiresAt: new Date(Date.now() + 86_400_000),
      });
    }
    return { ...account, profileId: profile.id };
  }

  const search = (center, params = {}) =>
    seeker.get('/api/v1/providers/search').query({ lat: center.lat, lng: center.lng, ...params });

  it('honours the provider travel limit as well as the seeker radius', async () => {
    const far = await provider(north(BENGALURU, 15), { maxTravelKm: 10 });
    const first = await search(BENGALURU, { radiusKm: 25 }).expect(200);
    expect(first.body.data.map((p) => p.id)).not.toContain(far.profileId);

    await far.agent.put('/api/v1/providers/me/profile').send({ maxTravelKm: 20 }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await search(BENGALURU, { radiusKm: 25 }).expect(200);
    expect(second.body.meta.cached).toBe(false);
    const found = second.body.data.find((p) => p.id === far.profileId);
    // Measured from the grid-snapped point (13.10 N, ~14.45 km) and rounded to whole km.
    expect(found.distanceKm).toBeGreaterThanOrEqual(14);
    expect(found.distanceKm).toBeLessThanOrEqual(16);
    // No contact data or exact location in public results (plan D5).
    for (const key of [
      'phone',
      'email',
      'addressLine1',
      'postalCode',
      'latitude',
      'dateOfBirth',
      'photoKey',
    ]) {
      expect(found).not.toHaveProperty(key);
    }

    const narrow = await search(BENGALURU, { radiusKm: 10 }).expect(200);
    expect(narrow.body.data.map((p) => p.id)).not.toContain(far.profileId);
  });

  it('never returns unverified or unavailable providers', async () => {
    const unverified = await provider(north(KOLKATA, 2), {}, { approve: false });
    const away = await provider(north(KOLKATA, 3), { isAvailable: false });
    const ok = await provider(north(KOLKATA, 4));
    const res = await search(KOLKATA, { radiusKm: 20 }).expect(200);
    const ids = res.body.data.map((p) => p.id);
    expect(ids).toEqual([ok.profileId]);
    expect(ids).not.toContain(unverified.profileId);
    expect(ids).not.toContain(away.profileId);
    await seeker.get(`/api/v1/providers/${unverified.profileId}`).expect(404);
    const publicView = await seeker.get(`/api/v1/providers/${ok.profileId}`).expect(200);
    expect(publicView.body.data).toMatchObject({
      id: ok.profileId,
      name: 'Search Provider',
      verified: true,
    });
    expect(publicView.body.data).not.toHaveProperty('phone');
  });

  it('caches identical searches and invalidates on verification and profile changes', async () => {
    await provider(north(CHENNAI, 1));
    const first = await search(CHENNAI).expect(200);
    expect(first.body.meta.cached).toBe(false);
    const second = await search(CHENNAI).expect(200);
    expect(second.body.meta.cached).toBe(true);
    expect(second.body.data).toEqual(
      first.body.data.map((item) => ({ ...item, photoUrl: item.photoUrl })),
    );

    const other = await provider(north(CHENNAI, 2), {}, { approve: false });
    await ctx.eventBus.emit('verification.decided', {
      userId: other.user.id,
      decision: 'approved',
    });
    const third = await search(CHENNAI).expect(200);
    expect(third.body.meta.cached).toBe(false);
  });

  it('filters and pages with a correct total', async () => {
    const made = [];
    for (let km = 1; km <= 5; km += 1) {
      made.push(
        await provider(
          north(PUNE, km),
          km % 2 ? { languages: ['mr', 'en'] } : { hourlyRate: 90_000 },
        ),
      );
    }
    const page1 = await search(PUNE, { limit: 2, page: 1 }).expect(200);
    expect(page1.body.meta).toMatchObject({ total: 5, totalPages: 3, page: 1, hasMore: true });
    expect(page1.body.data.map((p) => p.id)).toEqual([made[0].profileId, made[1].profileId]);
    const page3 = await search(PUNE, { limit: 2, page: 3 }).expect(200);
    expect(page3.body.data.map((p) => p.id)).toEqual([made[4].profileId]);
    expect(page3.body.meta.hasMore).toBe(false);

    const marathi = await search(PUNE, { language: 'mr' }).expect(200);
    expect(marathi.body.meta.total).toBe(3);
    const pricey = await search(PUNE, { minRate: 80_000 }).expect(200);
    expect(pricey.body.data.map((p) => p.id)).toEqual([made[1].profileId, made[3].profileId]);
    const sunday = await search(PUNE, { availableDay: 0 }).expect(200);
    expect(sunday.body.meta.total).toBe(0);
    await search(PUNE, { minRate: 5, maxRate: 1 }).expect(400);
  });

  it('caps the radius and restricts search to seekers and admins', async () => {
    const res = await search(JAIPUR, { radiusKm: 400 }).expect(200);
    expect(res.body.meta.radiusKm).toBe(ctx.env.rules.searchMaxRadiusKm);
    const { agent: providerAgent } = await registerUser(ctx, { role: 'provider' });
    await providerAgent.get('/api/v1/providers/search').query(JAIPUR).expect(403);
    await request(ctx.app).get('/api/v1/providers/search').query(JAIPUR).expect(401);
  });

  describe('location privacy (T6.1 security review)', () => {
    // Both providers sit in the same 0.01° grid cell (17.425–17.435 N), about 1.1 km apart.
    // Exactly, NEAR is 4.98 km and FAR is 6.09 km from the centre; their snapped point is 5.56 km.
    const HYDERABAD = { lat: 17.38, lng: 78.48 };
    const NEAR = { lat: 17.4251, lng: 78.48 };
    const FAR = { lat: 17.4349, lng: 78.48 };
    let near;
    let far;
    beforeAll(async () => {
      // A travel limit of 6 km would exclude FAR if the exact point were used.
      near = await provider(NEAR, { maxTravelKm: 6 });
      far = await provider(FAR, { maxTravelKm: 6 });
    });

    it('rounds fractional radii to whole km, so nearby radii share one result', async () => {
      const a = await search(HYDERABAD, { radiusKm: 5.4 }).expect(200);
      expect(a.body.meta.radiusKm).toBe(5);
      const b = await search(HYDERABAD, { radiusKm: 4.6 }).expect(200);
      expect(b.body.meta.radiusKm).toBe(5);
      expect(b.body.meta.cached).toBe(true);
      const c = await search(HYDERABAD, { radiusKm: 5.5 }).expect(200);
      expect(c.body.meta.radiusKm).toBe(6);
      await search(HYDERABAD, { radiusKm: 0.4 }).expect(400);
    });

    it('returns distances in whole km only', async () => {
      const res = await search(HYDERABAD, { radiusKm: 10 }).expect(200);
      const ours = res.body.data.filter((p) => [near.profileId, far.profileId].includes(p.id));
      expect(ours).toHaveLength(2);
      for (const item of ours) {
        expect(Number.isInteger(item.distanceKm)).toBe(true);
        expect(item.distanceKm).toBe(6);
      }
    });

    it('cannot tell apart two providers in the same ~1 km cell at any radius boundary', async () => {
      for (let radiusKm = 1; radiusKm <= 8; radiusKm += 1) {
        const res = await search(HYDERABAD, { radiusKm }).expect(200);
        const byId = new Map(res.body.data.map((p) => [p.id, p]));
        const a = byId.get(near.profileId);
        const b = byId.get(far.profileId);
        // Exact distances would include NEAR but not FAR at 5 and 6 km; snapped, both flip at 6.
        expect(Boolean(a)).toBe(Boolean(b));
        expect(Boolean(a)).toBe(radiusKm >= 6);
        if (a) {
          expect(a.distanceKm).toBe(b.distanceKm);
          expect(a.approxLocation).toEqual(b.approxLocation);
        }
      }
    });
  });

  it('uses the spatial index (EXPLAIN)', async () => {
    const { sql, bindings } = ctx.modules.discovery.service.repo.toSQL(
      ctx.modules.discovery.service.normalize({ ...BENGALURU, radiusKm: 25, page: 1, limit: 20 }),
    );
    // eslint-disable-next-line no-restricted-syntax -- EXPLAIN of the repository's own parameterized SQL
    const [rows] = await db.raw(`EXPLAIN ${sql}`, bindings);
    const location = rows.find((row) => row.table === 'pl');
    expect(location.key).toBe('provider_locations_location_sidx');
  });
});
