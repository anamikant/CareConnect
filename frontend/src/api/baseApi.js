import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { sessionEnded, sessionStarted } from '../features/auth/sessionActions.js';

/**
 * RTK Query base (plan A18). Cookies carry the session (`credentials: 'include'`); no token is ever
 * stored in JavaScript. On a 401 the client refreshes the session **once** for all requests in
 * flight (single-flight), retries the request, and otherwise ends the session.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/** Absolute base URL (fetch in tests needs one; in the browser this is the same origin). */
export const apiBaseUrl = () => new URL(API_BASE, window.location.origin).toString();

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBaseUrl(),
  credentials: 'include',
});

// Endpoints whose 401 means "wrong credentials", never "session expired".
const NO_REFRESH = [
  '/auth/login',
  '/auth/refresh',
  '/auth/register',
  '/auth/password',
  '/auth/logout',
];

let refreshing = null;

function urlOf(args) {
  return typeof args === 'string' ? args : args.url;
}

export async function baseQueryWithReauth(args, api, extraOptions) {
  let result = await rawBaseQuery(args, api, extraOptions);
  const url = urlOf(args);
  if (result.error?.status !== 401 || NO_REFRESH.some((prefix) => url.startsWith(prefix))) {
    return result;
  }
  refreshing ??= Promise.resolve(
    rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extraOptions),
  ).finally(() => {
    refreshing = null;
  });
  const refreshed = await refreshing;
  if (refreshed.data) {
    api.dispatch(sessionStarted(refreshed.data.data.user));
    result = await rawBaseQuery(args, api, extraOptions);
  } else {
    api.dispatch(sessionEnded());
  }
  return result;
}

/** Feature APIs add their endpoints with `baseApi.injectEndpoints`. */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'Me',
    'Profile',
    'Verification',
    'AdminVerification',
    'Providers',
    'CareRequest',
    'Booking',
    'Notification',
    'Review',
    'Report',
    'AdminUser',
    'AdminBooking',
    'AdminReport',
    'AdminReview',
    'Audit',
    'Admin',
    'Dashboard',
  ],
  endpoints: () => ({}),
});

/** Unwraps the API envelope `{ data, meta }`. */
export const unwrap = (response) => response.data;
