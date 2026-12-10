import { boundingBox, boxPolygonWkt, pointWkt } from '../../db/spatial.js';

/**
 * Provider search SQL (plan A16, T3.1). Discovery is one of the two modules allowed read-only
 * joins across other modules' tables (§5.3): `provider_locations`, `provider_profiles` and the
 * provider child tables. Everything is parameterized.
 */

const GEOM = "ST_GeomFromText(?, 4326, 'axis-order=long-lat')";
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
      .whereRaw(`MBRContains(${GEOM}, pl.location)`, [boxPolygonWkt(boundingBox(center, radiusKm))])
      .where('pp.verification_status', 'approved')
      .where('pp.is_available', 1)
      .whereRaw(`ST_Distance_Sphere(pl.location, ${GEOM}) <= ?`, [centerWkt, radiusKm * 1000])
      .whereRaw(`ST_Distance_Sphere(pl.location, ${GEOM}) <= pp.max_travel_km * 1000`, [centerWkt]);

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
        .select(
          db.raw(`ST_Distance_Sphere(pl.location, ${GEOM}) AS distance_m`, [pointWkt(center)]),
        )
        .select(db.raw('COUNT(*) OVER() AS total'))
        .orderBy('distance_m')
        .orderBy('pp.id')
        .limit(limit)
        .offset(offset);
    },

    /** The search SQL for EXPLAIN tests. */
    toSQL: (params) => baseQuery(params).select('pp.id').toSQL().toNative(),
  };
}
