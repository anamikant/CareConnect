import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { distanceSql, pointSql, withinBoxSql } from '../../src/db/spatial.js';
import { createAdminDb } from '../helpers/db.js';
import {
  DELHI,
  DELHI_MUMBAI_M,
  expectWithin1Percent,
  LONDON,
  LONDON_PARIS_M,
  MUMBAI,
  PARIS,
} from '../helpers/geo.js';

const within1Percent = (actual, expected) => expectWithin1Percent(expect, actual, expected);

/** Point `km` kilometres due north of `from`. */
const north = (from, km) => ({ lat: from.lat + km / 111.19, lng: from.lng });

describe('spatial helpers (MySQL)', () => {
  let db;

  beforeAll(async () => {
    db = createAdminDb();
    await db.raw(
      `CREATE TEMPORARY TABLE tmp_places (
         id INT PRIMARY KEY, location POINT NOT NULL SRID 4326, SPATIAL INDEX (location))`,
    );
    await db('tmp_places').insert([
      { id: 1, location: pointSql(db, MUMBAI) },
      { id: 2, location: pointSql(db, north(DELHI, 15)) },
      { id: 3, location: pointSql(db, north(DELHI, 5)) },
    ]);
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('stores latitude and longitude on the right axes', async () => {
    const [rows] = await db.raw(
      'SELECT ST_Latitude(location) AS lat, ST_Longitude(location) AS lng, ST_SRID(location) AS srid FROM tmp_places WHERE id = 1',
    );
    expect(rows[0].lat).toBeCloseTo(MUMBAI.lat, 6);
    expect(rows[0].lng).toBeCloseTo(MUMBAI.lng, 6);
    expect(rows[0].srid).toBe(4326);
  });

  it('matches known city distances within 1%', async () => {
    const rows = await db('tmp_places')
      .select({ distance: distanceSql(db, 'location', DELHI) })
      .where({ id: 1 });
    within1Percent(rows[0].distance, DELHI_MUMBAI_M);

    const [london] = await db.raw(
      "SELECT ST_Distance_Sphere(ST_GeomFromText(?, 4326, 'axis-order=long-lat'), ST_GeomFromText(?, 4326, 'axis-order=long-lat')) AS d",
      [`POINT(${LONDON.lng} ${LONDON.lat})`, `POINT(${PARIS.lng} ${PARIS.lat})`],
    );
    within1Percent(london[0].d, LONDON_PARIS_M);
  });

  it('filters by bounding box, then by exact distance', async () => {
    const inBox = (radiusKm) =>
      db('tmp_places')
        .select('id')
        .where(withinBoxSql(db, 'location', DELHI, radiusKm))
        .orderBy('id')
        .then((rows) => rows.map((row) => row.id));

    expect(await inBox(10)).toEqual([3]);
    expect(await inBox(20)).toEqual([2, 3]);

    const rows = await db('tmp_places')
      .select('id', { distance: distanceSql(db, 'location', DELHI) })
      .whereIn('id', [2, 3])
      .orderBy('distance');
    expect(rows.map((row) => row.id)).toEqual([3, 2]);
    within1Percent(rows[1].distance, 15_000);
  });
});
