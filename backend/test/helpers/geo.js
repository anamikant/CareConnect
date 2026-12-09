/** City fixtures for spatial tests. */
export const DELHI = { lat: 28.6139, lng: 77.209 };
export const MUMBAI = { lat: 19.076, lng: 72.8777 };
export const LONDON = { lat: 51.5074, lng: -0.1278 };
export const PARIS = { lat: 48.8566, lng: 2.3522 };

/** Published great-circle distances, in metres. */
export const DELHI_MUMBAI_M = 1_148_000;
export const LONDON_PARIS_M = 343_500;

/** Asserts `actual` is within 1% of `expected`. */
export function expectWithin1Percent(expect, actual, expected) {
  expect(Math.abs(actual - expected) / expected).toBeLessThan(0.01);
}
