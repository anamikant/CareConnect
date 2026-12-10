/* global __ENV */
import { check, sleep } from 'k6';
import http from 'k6/http';

/**
 * Search smoke test (plan T6.1). Signs in once as a seeker, then searches around a few Indian
 * cities with varying filters. Run with the MySQL slow query log on (see perf/README.md):
 *
 *   k6 run -e API=http://localhost:5000/api/v1 -e EMAIL=seeker@demo.test -e PASSWORD=... perf/k6-search-smoke.js
 */
export const options = {
  vus: 20,
  duration: '1m',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
  },
};

const API = __ENV.API || 'http://localhost:5000/api/v1';
const ORIGIN = __ENV.ORIGIN || 'http://localhost:5173';
const CITIES = [
  { lat: 28.6139, lng: 77.209 },
  { lat: 19.076, lng: 72.8777 },
  { lat: 12.9716, lng: 77.5946 },
  { lat: 26.9124, lng: 75.7873 },
];
const SPECIALIZATIONS = ['', 'elderly_care', 'nursing', 'dementia_care'];

export function setup() {
  const res = http.post(
    `${API}/auth/login`,
    JSON.stringify({ email: __ENV.EMAIL, password: __ENV.PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Origin: ORIGIN } },
  );
  check(res, { 'signed in': (r) => r.status === 200 });
  return { cookie: res.cookies.cc_at[0].value };
}

export default function search({ cookie }) {
  const city = CITIES[Math.floor(Math.random() * CITIES.length)];
  const specialization = SPECIALIZATIONS[Math.floor(Math.random() * SPECIALIZATIONS.length)];
  const radiusKm = [10, 25, 50][Math.floor(Math.random() * 3)];
  const query = `lat=${city.lat}&lng=${city.lng}&radiusKm=${radiusKm}${
    specialization ? `&specialization=${specialization}` : ''
  }`;
  const res = http.get(`${API}/providers/search?${query}`, {
    cookies: { cc_at: cookie },
  });
  check(res, {
    'status 200': (r) => r.status === 200,
    'has results array': (r) => Array.isArray(r.json('data')),
  });
  sleep(0.5);
}
