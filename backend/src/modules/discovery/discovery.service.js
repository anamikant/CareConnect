import { createHash } from 'node:crypto';
import { EVENTS } from '@careconnect/shared';
import { NotFoundError } from '../../core/errors/index.js';
import { offsetMeta } from '../../core/utils/pagination.js';
import { snapToGrid } from '../../db/spatial.js';
import { createDiscoveryRepository } from './discovery.repository.js';

export const SEARCH_CACHE_TTL_SECONDS = 60;
const VERSION_KEY = 'providers:ver';
const FILTER_KEYS = [
  'specialization',
  'serviceType',
  'language',
  'minRate',
  'maxRate',
  'minExperience',
  'availableDay',
];


/**
 * Provider discovery (plan T3.1): a spatial search that honours both the seeker's radius and each
 * provider's travel limit, cached per normalized query under a version counter. Profile and
 * verification changes bump the version, so no keys are scanned. Signed photo URLs are added
 * after the cache read and never cached.
 */
export function createDiscoveryService({ db, env, cache, eventBus, files, providerProfiles }) {
  const repo = createDiscoveryRepository(db);
  const maxRadiusKm = env.rules.searchMaxRadiusKm;

  const bump = () => cache.incr(VERSION_KEY).catch(() => {});
  eventBus?.on(EVENTS.PROVIDER_PROFILE_UPDATED, bump);
  eventBus?.on(EVENTS.USER_STATUS_CHANGED, ({ role }) => role === 'provider' && bump());
  eventBus?.on(EVENTS.VERIFICATION_DECIDED, bump);

  function normalize(query) {
    const filters = Object.fromEntries(
      FILTER_KEYS.filter((key) => query[key] !== undefined).map((key) => [key, query[key]]),
    );
    return {
      // The center snaps to the 0.01° grid so nearby searches share cache entries (A17); the
      // radius is whole km so it cannot be used to measure a provider's distance (plan §8.4).
      center: snapToGrid(query),
      radiusKm: Math.max(1, Math.round(Math.min(query.radiusKm, maxRadiusKm))),
      filters,
      page: query.page,
      limit: query.limit,
    };
  }

  async function withPhotos(items) {
    return Promise.all(
      items.map(async ({ photoKey, ...item }) => ({
        ...item,
        photoUrl: await files.signedUrl(photoKey),
      })),
    );
  }

  return {
    normalize,
    repo,

    async search(query) {
      const params = normalize(query);
      const version = (await cache.get(VERSION_KEY)) ?? 0;
      const hash = createHash('sha1').update(JSON.stringify(params)).digest('hex');
      const key = `prov:search:v${version}:${hash}`;

      let result = await cache.get(key);
      const cached = Boolean(result);
      if (!result) {
        const rows = await repo.search({ ...params, offset: (params.page - 1) * params.limit });
        const views = await providerProfiles.publicViews(rows);
        result = {
          total: rows.length ? Number(rows[0].total) : 0,
          items: views.map((view, index) => ({
            ...view,
            // Whole km from the grid-snapped provider point; never finer (plan §8.4).
            distanceKm: Math.round(Number(rows[index].distance_m) / 1000),
            approxLocation: {
              lat: Number(rows[index].approx_lat),
              lng: Number(rows[index].approx_lng),
            },
          })),
        };
        await cache.set(key, result, SEARCH_CACHE_TTL_SECONDS);
      }
      return {
        items: await withPhotos(result.items),
        meta: {
          ...offsetMeta({ page: params.page, limit: params.limit, total: result.total }),
          radiusKm: params.radiusKm,
          cached,
        },
      };
    },

    /** A verified provider's public profile (no contact data, plan D5). */
    async getProvider(profileId) {
      const row = await providerProfiles.getRowById(profileId);
      if (!row || row.verification_status !== 'approved' || !(await repo.ownerActive(row.user_id)))
        throw new NotFoundError('Provider not found');
      const [view] = await providerProfiles.publicViews([row]);
      const [withPhoto] = await withPhotos([view]);
      return withPhoto;
    },
  };
}
