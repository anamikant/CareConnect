/**
 * Geocoding adapter (plan A4): `geocode(address)` and `reverse(lat, lng)`, each resolving to
 * `{ lat, lng, formattedAddress, city, state, postalCode, country } | null`.
 * The `none` driver resolves to null (clients then send coordinates themselves). The `google`
 * driver uses the server-side key, which never reaches the browser.
 */

const GOOGLE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
const TIMEOUT_MS = 5000;

export function createNoGeocoder() {
  return {
    driver: 'none',
    enabled: false,
    async geocode() {
      return null;
    },
    async reverse() {
      return null;
    },
    async close() {},
  };
}

function component(result, type, short = false) {
  const match = result.address_components?.find((c) => c.types.includes(type));
  return match ? (short ? match.short_name : match.long_name) : null;
}

/** Google result → our shape. Exported for tests. */
export function fromGoogleResult(result) {
  if (!result?.geometry?.location) return null;
  return {
    lat: result.geometry.location.lat,
    lng: result.geometry.location.lng,
    formattedAddress: result.formatted_address ?? null,
    city: component(result, 'locality') ?? component(result, 'administrative_area_level_2'),
    state: component(result, 'administrative_area_level_1'),
    postalCode: component(result, 'postal_code'),
    country: component(result, 'country', true),
  };
}

export function createGoogleGeocoder({ googleServerKey, fetchImpl = fetch, region = 'in' }) {
  async function call(params) {
    const url = new URL(GOOGLE_URL);
    for (const [key, value] of Object.entries({ ...params, key: googleServerKey, region })) {
      url.searchParams.set(key, String(value));
    }
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Geocoding failed with HTTP ${res.status}`);
    const body = await res.json();
    if (body.status === 'ZERO_RESULTS') return null;
    if (body.status !== 'OK') throw new Error(`Geocoding failed: ${body.status}`);
    return fromGoogleResult(body.results?.[0]);
  }

  return {
    driver: 'google',
    enabled: true,
    geocode: (address) => call({ address }),
    reverse: (lat, lng) => call({ latlng: `${lat},${lng}` }),
    async close() {},
  };
}

/** @param {object} config `env.geocoding` */
export async function createGeocoder(config) {
  if (config.driver === 'google') return createGoogleGeocoder(config);
  return createNoGeocoder();
}
