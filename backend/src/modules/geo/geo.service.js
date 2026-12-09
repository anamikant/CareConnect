import { BadRequestError } from '../../core/errors/index.js';

/**
 * Location rules for profiles (plan T2.1): coordinates sent by a client must lie inside the
 * configured bounds (India by default); without coordinates the address is geocoded on the server.
 */
export function createGeoService({ env, geocoder }) {
  const { minLat, minLng, maxLat, maxLng } = env.geoBounds;

  function inBounds(lat, lng) {
    return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
  }

  function assertInBounds(lat, lng) {
    if (!inBounds(lat, lng)) {
      throw new BadRequestError('The location is outside the supported area', {
        code: 'LOCATION_OUT_OF_BOUNDS',
        details: [{ path: 'body.latitude', message: 'The location is outside the supported area' }],
      });
    }
  }

  return {
    enabled: geocoder.enabled,
    inBounds,

    /**
     * @param {{ latitude?: number|null, longitude?: number|null }} coords From the client.
     * @param {string} [addressText] Used to geocode when no coordinates were sent.
     * @returns {Promise<{ lat: number, lng: number } | null>}
     */
    async resolve(coords, addressText) {
      if (coords.latitude != null && coords.longitude != null) {
        assertInBounds(coords.latitude, coords.longitude);
        return { lat: coords.latitude, lng: coords.longitude };
      }
      if (!addressText || !geocoder.enabled) return null;
      const found = await geocoder.geocode(addressText);
      if (!found) return null;
      assertInBounds(found.lat, found.lng);
      return { lat: found.lat, lng: found.lng };
    },

    geocode: (address) => geocoder.geocode(address),
    reverse: (lat, lng) => geocoder.reverse(lat, lng),
  };
}

/** Joins address parts into one line for geocoding. */
export function addressLine(parts) {
  return [
    parts.addressLine1,
    parts.addressLine2,
    parts.city,
    parts.state,
    parts.postalCode,
    parts.country,
  ]
    .filter(Boolean)
    .join(', ');
}
