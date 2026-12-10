import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Alert } from '../../../components/ui/index.js';
import { loadGoogleMaps } from '../../../lib/googleMaps.js';

/**
 * Map of the results (only offered when a browser Maps key is set). Markers sit on each carer's
 * approximate location (rounded to about 1 km); exact addresses are never sent to seekers.
 */
export default function ResultsMap({ center, radiusKm, providers }) {
  const element = useRef(null);
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let markers = [];
    let circle;
    loadGoogleMaps()
      .then((maps) => {
        if (!element.current) return;
        const map = new maps.Map(element.current, { center, zoom: 11, mapTypeControl: false });
        circle = new maps.Circle({
          map,
          center,
          radius: radiusKm * 1000,
          fillOpacity: 0.05,
          strokeOpacity: 0.4,
        });
        map.fitBounds(circle.getBounds());
        markers = providers.map((provider) => {
          const marker = new maps.Marker({
            map,
            position: provider.approxLocation,
            title: `${provider.name} · ${provider.distanceKm} km`,
          });
          marker.addListener('click', () => navigate(`/seeker/providers/${provider.id}`));
          return marker;
        });
      })
      .catch(() => setFailed(true));
    return () => {
      markers.forEach((marker) => marker.setMap(null));
      circle?.setMap(null);
    };
  }, [center, radiusKm, providers, navigate]);

  if (failed)
    return <Alert tone="warning">The map could not be loaded. Use the list view instead.</Alert>;
  return (
    <div
      ref={element}
      className="h-[28rem] w-full rounded-2xl border border-slate-200"
      aria-label="Map of results"
    />
  );
}
