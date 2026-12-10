import { useState } from 'react';
import { Alert, Button } from '../../../components/ui/index.js';
import { controlClass } from '../../../components/ui/Input.jsx';

function toNumber(text) {
  if (String(text).trim() === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

/**
 * Coordinates for an address: from Places, from the browser's geolocation, or typed in. Without
 * coordinates the server geocodes the address when it can.
 */
export default function CoordinatesField({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  function locate() {
    if (!navigator.geolocation) {
      setMessage('Your browser cannot share its location.');
      return;
    }
    setBusy(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBusy(false);
        onChange({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setBusy(false);
        setMessage('We could not read your location. Enter the coordinates or try again.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  // Typed text is kept as typed ("12." stays "12."); a new value from outside replaces it.
  const [drafts, setDrafts] = useState({ latitude: '', longitude: '' });
  const shown = {};
  for (const key of ['latitude', 'longitude']) {
    const parsed = toNumber(drafts[key]);
    shown[key] = parsed === (value[key] ?? null) ? drafts[key] : String(value[key] ?? '');
  }
  const set = (key) => (event) => {
    setDrafts({ ...shown, [key]: event.target.value });
    onChange({ ...value, [key]: toNumber(event.target.value) });
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">Map location</p>
        <Button variant="secondary" size="sm" onClick={locate} loading={busy}>
          Use my current location
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-600">
          Latitude
          <input
            className={controlClass}
            inputMode="decimal"
            value={shown.latitude}
            onChange={set('latitude')}
          />
        </label>
        <label className="text-xs text-slate-600">
          Longitude
          <input
            className={controlClass}
            inputMode="decimal"
            value={shown.longitude}
            onChange={set('longitude')}
          />
        </label>
      </div>
      {message && <Alert tone="warning">{message}</Alert>}
    </div>
  );
}
