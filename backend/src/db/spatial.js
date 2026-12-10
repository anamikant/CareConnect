/**
 * Spatial SQL helpers for MySQL 8 with SRID 4326 (plan A16).
 *
 * Axis order is the usual source of bugs: SRID 4326 is defined latitude-first, but WKT is
 * written `POINT(x y)`. Every geometry here is built with `'axis-order=long-lat'`, so WKT is
 * always `POINT(lng lat)` and callers always pass `{ lat, lng }` objects, never bare pairs.
 */

export const SRID = 4326;

/** Earth radius MySQL's ST_Distance_Sphere uses by default, in metres. */
export const EARTH_RADIUS_M = 6_370_986;

const KM_PER_DEGREE_LAT = (Math.PI * EARTH_RADIUS_M) / 180 / 1000;

const GEOM_FROM_TEXT = "ST_GeomFromText(?, 4326, 'axis-order=long-lat')";
const DISTANCE_SQL = `ST_Distance_Sphere(??, ${GEOM_FROM_TEXT})`;
const MBR_CONTAINS_SQL = `MBRContains(${GEOM_FROM_TEXT}, ??)`;

function assertLatLng({ lat, lng }) {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90)
    throw new RangeError(`Invalid latitude ${lat}`);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError(`Invalid longitude ${lng}`);
  }
}

const fmt = (value) => Number(value.toFixed(7)).toString();

/** `{ lat, lng }` → `'POINT(lng lat)'`. */
export function pointWkt(point) {
  assertLatLng(point);
  return `POINT(${fmt(point.lng)} ${fmt(point.lat)})`;
}

/**
 * Square box around `center` that contains every point within `radiusKm`. Latitude is clamped to
 * ±90 and longitude to ±180 (the box is never split across the antimeridian, which India never
 * reaches). Near the poles the longitude span widens to the full range.
 */
export function boundingBox(center, radiusKm) {
  assertLatLng(center);
  if (!(radiusKm > 0)) throw new RangeError(`Invalid radius ${radiusKm}`);
  const dLat = radiusKm / KM_PER_DEGREE_LAT;
  const cosLat = Math.cos((center.lat * Math.PI) / 180);
  const dLng = cosLat > 1e-9 ? radiusKm / (KM_PER_DEGREE_LAT * cosLat) : 180;
  return {
    minLat: Math.max(-90, center.lat - dLat),
    maxLat: Math.min(90, center.lat + dLat),
    minLng: Math.max(-180, center.lng - dLng),
    maxLng: Math.min(180, center.lng + dLng),
  };
}

/** Bounding box → closed WKT polygon in long-lat order. */
export function boxPolygonWkt({ minLat, maxLat, minLng, maxLng }) {
  const corners = [
    [minLng, minLat],
    [maxLng, minLat],
    [maxLng, maxLat],
    [minLng, maxLat],
    [minLng, minLat],
  ];
  return `POLYGON((${corners.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(', ')}))`;
}

/**
 * `{ lat, lng }` snapped to the 0.01° grid (about 1 km). Provider locations are only ever compared
 * at this precision, so no response can reveal the exact point (plan §8.4).
 */
export function snapToGrid({ lat, lng }) {
  const snap = (value) => Math.round(value * 100) / 100;
  return { lat: snap(lat), lng: snap(lng) };
}

/** Great-circle distance in metres, using the same sphere as MySQL's ST_Distance_Sphere. */
export function haversineMeters(a, b) {
  assertLatLng(a);
  assertLatLng(b);
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** SQL expression for an SRID 4326 point, e.g. for an INSERT value. */
export function pointSql(db, point) {
  return db.raw(GEOM_FROM_TEXT, [pointWkt(point)]);
}

/**
 * SQL expression: distance in metres from `column` (a POINT SRID 4326) to `center`.
 * @param {string} column Column identifier, e.g. `'pl.location'`.
 */
export function distanceSql(db, column, center) {
  return db.raw(DISTANCE_SQL, [column, pointWkt(center)]);
}

/**
 * SQL predicate: `column` lies inside the bounding box of `center` ± `radiusKm`.
 * This is the index-friendly pre-filter; follow it with an exact distance check.
 */
export function withinBoxSql(db, column, center, radiusKm) {
  return db.raw(MBR_CONTAINS_SQL, [boxPolygonWkt(boundingBox(center, radiusKm)), column]);
}
