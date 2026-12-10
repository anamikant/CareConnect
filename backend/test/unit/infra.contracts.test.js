import { describe, expect, it, vi } from 'vitest';
import { sleep } from '../../src/core/utils/time.js';
import { createMemoryCache, createRedisCache } from '../../src/infra/cache/index.js';
import { createFaceMatcher } from '../../src/infra/face/index.js';
import { createGeocoder, createGoogleGeocoder } from '../../src/infra/geocoding/index.js';
import { createConsoleMailer } from '../../src/infra/mail/index.js';
import { renderTemplate, TEMPLATE_NAMES } from '../../src/infra/mail/templates.js';
import { createMemoryPubSub, createRedisPubSub } from '../../src/infra/pubsub/index.js';

/** Contract shared by every cache driver. */
function cacheContract(label, factory) {
  describe(`cache contract: ${label}`, () => {
    it('gets, sets, deletes and expires JSON values', async () => {
      const cache = await factory();
      try {
        expect(await cache.get('missing')).toBeNull();
        await cache.set('obj', { a: 1, b: [2] });
        expect(await cache.get('obj')).toEqual({ a: 1, b: [2] });
        await cache.del('obj');
        expect(await cache.get('obj')).toBeNull();

        await cache.set('short', 'x', 1);
        expect(await cache.get('short')).toBe('x');
        await sleep(1100);
        expect(await cache.get('short')).toBeNull();
      } finally {
        await cache.close();
      }
    });

    it('increments counters whose TTL starts at creation and is not extended', async () => {
      const cache = await factory();
      try {
        const key = `ctr:${Math.random()}`;
        expect(await cache.incr(key, 1)).toBe(1);
        expect(await cache.incr(key, 1)).toBe(2);
        await sleep(600);
        expect(await cache.incr(key, 1)).toBe(3);
        await sleep(600);
        expect(await cache.incr(key, 1)).toBe(1);
        expect(await cache.incr(`nottl:${Math.random()}`)).toBe(1);
      } finally {
        await cache.close();
      }
    });
  });
}

function pubsubContract(label, factory) {
  describe(`pubsub contract: ${label}`, () => {
    it('delivers to subscribers of the channel only, until they unsubscribe', async () => {
      const bus = await factory();
      try {
        const a = [];
        const b = [];
        const offA = await bus.subscribe('notif:1', (m) => a.push(m));
        await bus.subscribe('notif:2', (m) => b.push(m));
        await bus.publish('notif:1', { id: 1 });
        await vi.waitFor(() => expect(a).toEqual([{ id: 1 }]));
        expect(b).toEqual([]);

        await offA();
        await bus.publish('notif:1', { id: 2 });
        await sleep(50);
        expect(a).toEqual([{ id: 1 }]);
      } finally {
        await bus.close();
      }
    });

    it('isolates a failing subscriber', async () => {
      const bus = await factory();
      try {
        const got = [];
        await bus.subscribe('c', () => {
          throw new Error('boom');
        });
        await bus.subscribe('c', (m) => got.push(m));
        await bus.publish('c', 'hello');
        await vi.waitFor(() => expect(got).toEqual(['hello']));
      } finally {
        await bus.close();
      }
    });
  });
}

cacheContract('memory', () => createMemoryCache());
pubsubContract('memory', () => createMemoryPubSub());

// Redis drivers run when a Redis is available (docker compose --profile scale up -d).
const redisUrl = process.env.TEST_REDIS_URL;
if (redisUrl) {
  cacheContract('redis', () => createRedisCache({ redisUrl }));
  pubsubContract('redis', () => createRedisPubSub({ redisUrl }));
}

describe('mail templates and console driver', () => {
  it('renders every template with subject, text and escaped html', () => {
    for (const name of TEMPLATE_NAMES) {
      const out = renderTemplate(name, {
        code: '123456',
        name: '<b>Asha</b>',
        decision: 'rejected',
        reason: 'blurry',
        inviterName: 'Root',
        acceptUrl: 'http://x/accept',
        loginUrl: 'http://x/login',
      });
      expect(out.subject).toBeTruthy();
      expect(out.text).toBeTruthy();
      expect(out.html).not.toContain('<b>Asha</b>');
    }
    expect(() => renderTemplate('nope')).toThrow(/Unknown mail template/);
  });

  it('keeps sent messages in the outbox', async () => {
    const mailer = createConsoleMailer({ from: 'CareConnect <no-reply@test>' });
    await mailer.send({ to: 'a@test.dev', template: 'otp', data: { code: '654321' } });
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0]).toMatchObject({ to: 'a@test.dev', template: 'otp' });
    expect(mailer.outbox[0].text).toContain('654321');
  });
});

describe('face and geocoding drivers', () => {
  it('none drivers are disabled and return no result', async () => {
    const face = await createFaceMatcher({ driver: 'none' });
    expect(face.enabled).toBe(false);
    expect(await face.compare(Buffer.alloc(1), Buffer.alloc(1))).toEqual({ similarity: null });
    const geo = await createGeocoder({ driver: 'none' });
    expect(await geo.geocode('Delhi')).toBeNull();
    expect(await geo.reverse(28.6, 77.2)).toBeNull();
  });

  it('google geocoder maps the response and never leaks failures as results', async () => {
    const fetchImpl = vi.fn(async (url) => {
      expect(String(url)).toContain('key=server-key');
      return {
        ok: true,
        json: async () => ({
          status: 'OK',
          results: [
            {
              formatted_address: 'Connaught Place, New Delhi',
              geometry: { location: { lat: 28.63, lng: 77.22 } },
              address_components: [
                { long_name: 'New Delhi', short_name: 'ND', types: ['locality'] },
                { long_name: 'Delhi', short_name: 'DL', types: ['administrative_area_level_1'] },
                { long_name: '110001', short_name: '110001', types: ['postal_code'] },
                { long_name: 'India', short_name: 'IN', types: ['country'] },
              ],
            },
          ],
        }),
      };
    });
    const geo = createGoogleGeocoder({ googleServerKey: 'server-key', fetchImpl });
    expect(await geo.geocode('CP Delhi')).toEqual({
      lat: 28.63,
      lng: 77.22,
      formattedAddress: 'Connaught Place, New Delhi',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      country: 'IN',
    });

    const empty = createGoogleGeocoder({
      googleServerKey: 'k',
      fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'ZERO_RESULTS' }) }),
    });
    expect(await empty.geocode('nowhere')).toBeNull();

    const denied = createGoogleGeocoder({
      googleServerKey: 'k',
      fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'REQUEST_DENIED' }) }),
    });
    await expect(denied.geocode('x')).rejects.toThrow(/REQUEST_DENIED/);
  });
});
