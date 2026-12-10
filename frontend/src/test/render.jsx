import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../app/router.jsx';
import { makeStore } from '../app/store.js';

export const SEEKER = {
  id: 1,
  name: 'Sita Seeker',
  email: 's@x.dev',
  phone: '+919800000001',
  role: 'seeker',
  status: 'active',
};
export const PROVIDER = {
  id: 2,
  name: 'Pia Provider',
  email: 'p@x.dev',
  phone: '+919800000002',
  role: 'provider',
  status: 'active',
};
export const adminWith = (permissions) => ({
  id: 3,
  name: 'Ada Admin',
  email: 'a@x.dev',
  phone: null,
  role: 'admin',
  status: 'active',
  permissions,
});

/** Renders the real route table at `path` with the given signed-in user (or a guest). */
export function renderApp(path, { user = null, appRoutes = routes } = {}) {
  const store = makeStore({ auth: { status: user ? 'authenticated' : 'guest', user } });
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const utils = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...utils, store, router };
}

/** A `fetch` stub answering by `METHOD /path` (path after /api/v1). */
export function stubFetch(handlers) {
  const calls = [];
  const fetchMock = async (input) => {
    const request = input instanceof Request ? input : new Request(input);
    const path = new URL(request.url).pathname.replace(/^\/api\/v1/, '');
    const key = `${request.method} ${path}`;
    const body = request.method === 'GET' ? null : await request.clone().text();
    calls.push({ key, body: body ? JSON.parse(body) : null });
    const handler = handlers[key];
    if (!handler)
      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'nope' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    const { status = 200, json } = typeof handler === 'function' ? handler(calls.at(-1)) : handler;
    return new Response(json === undefined ? null : JSON.stringify(json), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  globalThis.fetch = fetchMock;
  return calls;
}

/** `stubFetch` handlers answering that the signed-in member's profile is complete. */
export const COMPLETE_PROFILES = {
  'GET /seekers/me/profile': {
    json: { data: { exists: true, isComplete: true, missingFields: [] } },
  },
  'GET /providers/me/profile': {
    json: { data: { exists: true, isComplete: true, missingFields: [] } },
  },
};
