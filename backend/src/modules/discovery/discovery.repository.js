import { boundingBox, boxPolygonWkt, pointWkt } from '../../db/spatial.js';

/**
 * Provider search SQL (plan A16, T3.1). Discovery is one of the two modules allowed read-only
 * joins across other modules' tables (§5.3): `provider_locations`, `provider_profiles` and the
 * provider child tables. Everything is parameterized.
 */

/**
 * Location privacy (plan §8.4, T6.1 security review): every distance below is measured from the
 * provider's point snapped to the 0.01° grid (about 1 km), the same point the map shows, so the
 * radius filter, travel limit and distance reveal nothing finer. The bounding box still filters
 * the exact column so the spatial index stays in use; it is widened by GRID_SLACK_KM, so snapping
 * can never move a match outside it. Each statement is a complete constant (no string-built SQL).
 */
export const GRID_SLACK_KM = 1;
const IN_BOX = "MBRContains(ST_GeomFromText(?, 4326, 'axis-order=long-lat'), pl.location)";
const DISTANCE_M =
  "ST_Distance_Sphere(ST_GeomFromText(CONCAT('POINT(', ROUND(ST_Longitude(pl.location), 2), ' ', ROUND(ST_Latitude(pl.location), 2), ')'), 4326, 'axis-order=long-lat'), ST_GeomFromText(?, 4326, 'axis-order=long-lat')) AS distance_m";
// Results carry an approximate location (about 1 km) for the map, never the exact point.
const APPROX_LOCATION =
  'ROUND(ST_Latitude(pl.location), 2) AS approx_lat, ROUND(ST_Longitude(pl.location), 2) AS approx_lng';
const WITHIN_RADIUS =
  "ST_Distance_Sphere(ST_GeomFromText(CONCAT('POINT(', ROUND(ST_Longitude(pl.location), 2), ' ', ROUND(ST_Latitude(pl.location), 2), ')'), 4326, 'axis-order=long-lat'), ST_GeomFromText(?, 4326, 'axis-order=long-lat')) <= ?";
const WITHIN_TRAVEL =
  "ST_Distance_Sphere(ST_GeomFromText(CONCAT('POINT(', ROUND(ST_Longitude(pl.location), 2), ' ', ROUND(ST_Latitude(pl.location), 2), ')'), 4326, 'axis-order=long-lat'), ST_GeomFromText(?, 4326, 'axis-order=long-lat')) <= pp.max_travel_km * 1000";
const CHILD_FILTERS = {
  specialization: 'provider_specializations',
  serviceType: 'provider_service_types',
  language: 'provider_languages',
};

export function createDiscoveryRepository(db) {
  function baseQuery({ center, radiusKm, filters }) {
    const centerWkt = pointWkt(center);
    // Drive the plan from the spatial index: the bounding box is the selective filter at scale,
    // but on small tables MySQL would otherwise start from provider_profiles.
    const query = db
      .from(db.raw('provider_locations AS pl FORCE INDEX (provider_locations_location_sidx)'))
      .joinRaw('STRAIGHT_JOIN provider_profiles AS pp ON pp.id = pl.provider_profile_id')
      .whereRaw(IN_BOX, [boxPolygonWkt(boundingBox(center, radiusKm + GRID_SLACK_KM))])
      .where('pp.verification_status', 'approved')
      .where('pp.is_available', 1)
      // Suspended and deleted providers drop out of search (plan T5.2).
      .whereExists(
        db('users')
          .select(db.raw('1'))
          .whereRaw('users.id = pp.user_id')
          .where('users.status', 'active'),
      )
      .whereRaw(WITHIN_RADIUS, [centerWkt, radiusKm * 1000])
      .whereRaw(WITHIN_TRAVEL, [centerWkt]);

    for (const [key, table] of Object.entries(CHILD_FILTERS)) {
      if (filters[key]) {
        query.whereExists(
          db(table)
            .select(db.raw('1'))
            .whereRaw('?? = pp.id', [`${table}.provider_profile_id`])
            .where('code', filters[key]),
        );
      }
    }
    if (filters.availableDay !== undefined) {
      query.whereExists(
        db('provider_availability_slots')
          .select(db.raw('1'))
          .whereRaw('provider_availability_slots.provider_profile_id = pp.id')
          .where('day_of_week', filters.availableDay),
      );
    }
    if (filters.minRate !== undefined) query.where('pp.hourly_rate', '>=', filters.minRate);
    if (filters.maxRate !== undefined) query.where('pp.hourly_rate', '<=', filters.maxRate);
    if (filters.minExperience !== undefined)
      query.where('pp.experience_years', '>=', filters.minExperience);
    return query;
  }

  return {
    /** One page ordered by distance, with the total from a window function. */
    search({ center, radiusKm, filters, limit, offset }) {
      return baseQuery({ center, radiusKm, filters })
        .select('pp.*')
        .select(db.raw(DISTANCE_M, [pointWkt(center)]))
        .select(db.raw(APPROX_LOCATION))
        .select(db.raw('COUNT(*) OVER() AS total'))
        .orderBy('distance_m')
        .orderBy('pp.id')
        .limit(limit)
        .offset(offset);
    },

    /** True when the provider's account is active (suspended or deleted ones are not shown). */
    async ownerActive(userId) {
      const row = await db('users').select('status').where({ id: userId }).first();
      return row?.status === 'active';
    },

    /** The search SQL for EXPLAIN tests. */
    toSQL: (params) => baseQuery(params).select('pp.id').toSQL().toNative(),
  };
}
