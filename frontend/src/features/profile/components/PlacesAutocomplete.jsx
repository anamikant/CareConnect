import { useEffect, useRef, useState } from 'react';
import { controlClass } from '../../../components/ui/Input.jsx';
import { loadGoogleMaps } from '../../../lib/googleMaps.js';

function part(place, type, short = false) {
  const found = place.address_components?.find((c) => c.types.includes(type));
  return found ? (short ? found.short_name : found.long_name) : '';
}

/**
 * Google Places search box (only rendered when a browser key is set). Picking a place fills the
 * address and coordinates through `onPlace`. If Maps fails to load, the box disappears and the
 * plain address form remains.
 */
export default function PlacesAutocomplete({ onPlace }) {
  const input = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let listener;
    loadGoogleMaps()
      .then((maps) => {
        if (!input.current) return;
        const box = new maps.places.Autocomplete(input.current, {
          componentRestrictions: { country: 'in' },
          fields: ['address_components', 'geometry', 'name'],
        });
        listener = box.addListener('place_changed', () => {
          const place = box.getPlace();
          if (!place.geometry?.location) return;
          onPlace({
            addressLine1:
              [part(place, 'street_number'), part(place, 'route')].filter(Boolean).join(' ') ||
              place.name ||
              '',
            city: part(place, 'locality') || part(place, 'administrative_area_level_2'),
            state: part(place, 'administrative_area_level_1'),
            postalCode: part(place, 'postal_code'),
            latitude: place.geometry.location.lat(),
            longitude: place.geometry.location.lng(),
          });
        });
      })
      .catch(() => setFailed(true));
    return () => listener?.remove();
  }, [onPlace]);

  if (failed) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-slate-700" htmlFor="places-search">
        Search your address
      </label>
      <input
        id="places-search"
        ref={input}
        className={controlClass}
        placeholder="Start typing an address"
      />
    </div>
  );
}
