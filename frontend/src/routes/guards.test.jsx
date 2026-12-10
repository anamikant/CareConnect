import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Outlet } from 'react-router';
import {
  adminWith,
  COMPLETE_PROFILES,
  PROVIDER,
  renderApp,
  SEEKER,
  stubFetch,
} from '../test/render.jsx';
import { RequirePermission } from './guards.jsx';

describe('route guards', () => {
  beforeEach(() => {
    stubFetch(COMPLETE_PROFILES);
  });

  it('sends a guest to the login page', async () => {
    const { router } = renderApp('/seeker');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('redirects a seeker away from /admin to their own dashboard', async () => {
    const { router } = renderApp('/admin', { user: SEEKER });
    expect(await screen.findByRole('heading', { name: /Welcome, Sita/ })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/seeker');
  });

  it('redirects a provider away from /seeker', async () => {
    const { router } = renderApp('/seeker', { user: PROVIDER });
    await screen.findByRole('heading', { name: /Welcome, Pia/ });
    expect(router.state.location.pathname).toBe('/provider');
  });

  it('keeps signed-in users out of guest-only pages', async () => {
    const { router } = renderApp('/register', { user: SEEKER });
    await screen.findByRole('heading', { name: /Welcome, Sita/ });
    expect(router.state.location.pathname).toBe('/seeker');
  });

  it('lets an admin with the permission in and sends others home', async () => {
    const routes = [
      { path: '/admin', element: <p>admin home</p> },
      { path: '/seeker', element: <p>seeker home</p> },
      {
        element: <RequirePermission permission="verification.review" />,
        children: [{ path: '/admin/verifications', element: <p>queue</p> }],
      },
      { element: <Outlet />, children: [] },
    ];
    renderApp('/admin/verifications', {
      user: adminWith(['verification.review']),
      appRoutes: routes,
    });
    expect(await screen.findByText('queue')).toBeTruthy();
  });

  it('sends an admin without the permission to the admin home', async () => {
    const routes = [
      { path: '/admin', element: <p>admin home</p> },
      {
        element: <RequirePermission permission="verification.review" />,
        children: [{ path: '/admin/verifications', element: <p>queue</p> }],
      },
    ];
    renderApp('/admin/verifications', { user: adminWith(['users.read']), appRoutes: routes });
    expect(await screen.findByText('admin home')).toBeTruthy();
    expect(screen.queryByText('queue')).toBeNull();
  });
});
