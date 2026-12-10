import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { rupeesToPaise } from '../../../lib/format.js';

/** Filter keys kept in the URL so a search can be shared and reloaded (plan T3.2). */
export const FILTER_KEYS = [
  'radiusKm',
  'specialization',
  'serviceType',
  'language',
  'minRate',
  'maxRate',
  'minExperience',
  'availableDay',
];

/**
 * The search state lives in the URL query. Rates in the URL are rupees (readable links); the API
 * receives paise. `center` comes from the URL or, failing that, `fallback` (the seeker's address).
 */
export function useSearchFilters(fallback) {
  const [params, setParams] = useSearchParams();

  const state = useMemo(() => {
    const values = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? '']));
    const lat = params.get('lat') ? Number(params.get('lat')) : fallback?.lat;
    const lng = params.get('lng') ? Number(params.get('lng')) : fallback?.lng;
    const page = Math.max(1, Number(params.get('page')) || 1);
    return {
      values,
      page,
      view: params.get('view') === 'map' ? 'map' : 'list',
      center: lat != null && lng != null ? { lat, lng } : null,
    };
  }, [params, fallback?.lat, fallback?.lng]);

  const apiParams = useMemo(() => {
    if (!state.center) return null;
    const query = { lat: state.center.lat, lng: state.center.lng, page: state.page, limit: 10 };
    for (const [key, value] of Object.entries(state.values)) {
      if (value === '') continue;
      query[key] = key === 'minRate' || key === 'maxRate' ? rupeesToPaise(value) : value;
    }
    return query;
  }, [state]);

  /** Replaces the filters (and resets to page 1), keeping the center and view. */
  function applyFilters(values) {
    const next = new URLSearchParams();
    for (const key of ['lat', 'lng', 'view']) if (params.get(key)) next.set(key, params.get(key));
    for (const key of FILTER_KEYS)
      if (values[key] !== '' && values[key] != null) next.set(key, String(values[key]));
    setParams(next);
  }

  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === '') next.delete(key);
      else next.set(key, String(value));
    }
    setParams(next);
  }

  return { ...state, apiParams, applyFilters, update };
}
