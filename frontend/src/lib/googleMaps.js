/**
 * Loads the Google Maps JavaScript API once, only when `VITE_GOOGLE_MAPS_BROWSER_KEY` is set
 * (plan §9.1). Without a key every map feature stays hidden.
 */
const KEY = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
let loading = null;

export const mapsEnabled = () => Boolean(KEY);

export function loadGoogleMaps() {
  if (!KEY) return Promise.reject(new Error('No Google Maps key'));
  if (window.google?.maps?.places) return Promise.resolve(window.google.maps);
  loading ??= new Promise((resolve, reject) => {
    const callback = `__ccMapsReady${Date.now()}`;
    window[callback] = () => {
      delete window[callback];
      resolve(window.google.maps);
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&libraries=places&region=IN&callback=${callback}`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error('Google Maps failed to load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}
