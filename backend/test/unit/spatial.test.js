import { describe, expect, it } from 'vitest';
import { boundingBox, boxPolygonWkt, haversineMeters, pointWkt } from '../../src/db/spatial.js';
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

describe('spatial helpers (unit)', () => {
  it('writes WKT in long-lat order', () => {
    expect(pointWkt(DELHI)).toBe('POINT(77.209 28.6139)');
    expect(pointWkt({ lat: -33.8688, lng: 151.2093 })).toBe('POINT(151.2093 -33.8688)');
  });

  it('rejects out-of-range and swapped-looking coordinates', () => {
    expect(() => pointWkt({ lat: 91, lng: 0 })).toThrow(RangeError);
    expect(() => pointWkt({ lat: 0, lng: 181 })).toThrow(RangeError);
    expect(() => pointWkt({ lat: Number.NaN, lng: 0 })).toThrow(RangeError);
  });

  it('computes known city distances within 1%', () => {
    within1Percent(haversineMeters(DELHI, MUMBAI), DELHI_MUMBAI_M);
    within1Percent(haversineMeters(LONDON, PARIS), LONDON_PARIS_M);
    expect(haversineMeters(DELHI, DELHI)).toBe(0);
  });

  it('builds a bounding box that contains the radius in every direction', () => {
    const box = boundingBox(DELHI, 10);
    for (const corner of [
      { lat: box.maxLat, lng: DELHI.lng },
      { lat: box.minLat, lng: DELHI.lng },
      { lat: DELHI.lat, lng: box.maxLng },
      { lat: DELHI.lat, lng: box.minLng },
    ]) {
      within1Percent(haversineMeters(DELHI, corner), 10_000);
    }
    expect(box.maxLng - box.minLng).toBeGreaterThan(box.maxLat - box.minLat);
  });

  it('clamps the box at the poles and edges', () => {
    const box = boundingBox({ lat: 89.99, lng: 179.99 }, 50);
    expect(box.maxLat).toBe(90);
    expect(box.maxLng).toBe(180);
  });

  it('writes a closed polygon in long-lat order', () => {
    const wkt = boxPolygonWkt({ minLat: 1, maxLat: 2, minLng: 10, maxLng: 20 });
    expect(wkt).toBe('POLYGON((10 1, 20 1, 20 2, 10 2, 10 1))');
  });
});
