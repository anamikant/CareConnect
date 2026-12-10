import { ALL_PERMISSIONS, PERMISSIONS } from '@careconnect/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { adminWith, renderApp, stubFetch } from '../../test/render.jsx';

const DASHBOARD = {
  users: { seeker: { active: 4, suspended: 1 }, provider: { active: 3 }, admin: { active: 1 } },
  verifications: { pending: 2 },
  pendingVerifications: 2,
  bookings: { confirmed: 5 },
  careRequests: { pending: 1 },
  reports: { open: 1 },
  openReports: 1,
  generatedAt: '2026-12-10T10:00:00Z',
};

describe('admin area permissions', () => {
  it('an admin with only verification.review sees only Verifications', async () => {
    stubFetch({ 'GET /admin/verifications': { json: { data: [], meta: {} } } });
    const { router } = renderApp('/admin', {
      user: adminWith([PERMISSIONS.VERIFICATION_REVIEW]),
    });
    const links = await screen.findAllByRole('link', { name: 'Verifications' });
    expect(links.length).toBeGreaterThan(0);
    for (const label of ['Users', 'Bookings', 'Reports', 'Reviews', 'Audit log', 'Admins']) {
      expect(screen.queryByRole('link', { name: label })).toBeNull();
    }
    expect(screen.queryByLabelText('Platform statistics')).toBeNull();

    await router.navigate('/admin/users');
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    await router.navigate('/admin/verifications');
    expect(await screen.findByRole('heading', { name: 'Verifications' })).toBeTruthy();
  });

  it('shows statistics with analytics.read', async () => {
    stubFetch({ 'GET /admin/dashboard': { json: { data: DASHBOARD } } });
    renderApp('/admin', { user: adminWith([PERMISSIONS.ANALYTICS_READ]) });
    const stats = await screen.findByLabelText('Platform statistics');
    expect(within(stats).getByText('Families')).toBeTruthy();
    expect(within(stats).getByText(/suspended 1/i)).toBeTruthy();
    expect(within(stats).getByRole('link', { name: /Open reports/ })).toBeTruthy();
  });
});

describe('users', () => {
  it('suspends a user after asking for a reason', async () => {
    const member = {
      id: 7,
      name: 'Sam Seeker',
      email: 'sam@x.dev',
      role: 'seeker',
      status: 'active',
      createdAt: '2026-12-01T00:00:00Z',
    };
    const calls = stubFetch({
      'GET /admin/users': { json: { data: [member], meta: {} } },
      'POST /admin/users/7/suspend': { json: { data: { ...member, status: 'suspended' } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/users', {
      user: adminWith([PERMISSIONS.USERS_READ, PERMISSIONS.USERS_MANAGE]),
    });
    await user.click(await screen.findByRole('button', { name: 'Suspend' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    expect(await within(dialog).findByText(/Give a reason/)).toBeTruthy();
    await user.type(within(dialog).getByLabelText('Reason'), 'Spam messages');
    await user.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.find((c) => c.key === 'POST /admin/users/7/suspend').body).toEqual({
      reason: 'Spam messages',
    });
  });

  it('read-only admins get no action buttons', async () => {
    stubFetch({
      'GET /admin/users': {
        json: {
          data: [{ id: 7, name: 'Sam', email: 's@x.dev', role: 'seeker', status: 'active' }],
          meta: {},
        },
      },
    });
    renderApp('/admin/users', { user: adminWith([PERMISSIONS.USERS_READ]) });
    expect(await screen.findByText('Sam')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Suspend' })).toBeNull();
  });
});

describe('reports', () => {
  it('starts a review and resolves with a note', async () => {
    const report = {
      id: 3,
      reason: 'no_show',
      details: 'Did not arrive at all.',
      status: 'open',
      bookingId: 9,
      reporter: { id: 1, name: 'Sita', role: 'seeker' },
      target: { id: 2, name: 'Pia', role: 'provider' },
      createdAt: '2026-12-09T10:00:00Z',
    };
    const calls = stubFetch({
      'GET /admin/reports': { json: { data: [report], meta: {} } },
      'POST /admin/reports/3/resolve': { json: { data: { ...report, status: 'resolved' } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/reports', { user: adminWith([PERMISSIONS.REPORTS_MANAGE]) });
    expect(await screen.findByText(/Did not arrive/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Note/), 'Warned the carer');
    await user.click(within(dialog).getByRole('button', { name: 'Resolve' }));
    await waitFor(() =>
      expect(calls.find((c) => c.key === 'POST /admin/reports/3/resolve')?.body).toEqual({
        status: 'resolved',
        note: 'Warned the carer',
      }),
    );
  });
});

describe('admins', () => {
  it('invites an admin with chosen permissions', async () => {
    const calls = stubFetch({
      'GET /admin/admins': {
        json: {
          data: [
            {
              id: 3,
              name: 'Ada Admin',
              email: 'a@x.dev',
              permissions: ALL_PERMISSIONS,
              pending: false,
              createdAt: '2026-12-01T00:00:00Z',
            },
          ],
        },
      },
      'POST /admin/admins': { status: 201, json: { data: { id: 8 } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/admins', { user: adminWith([PERMISSIONS.ADMINS_MANAGE]) });
    expect(await screen.findByText('(you)')).toBeTruthy();
    const form = screen.getByRole('form', { name: 'Invite an admin' });
    await user.type(within(form).getByLabelText(/Name/), 'Vic Reviewer');
    await user.type(within(form).getByLabelText(/Email/), 'vic@x.dev');
    await user.click(within(form).getByRole('button', { name: 'Send invitation' }));
    expect(await within(form).findByText(/at least one permission/)).toBeTruthy();
    await user.click(within(form).getByLabelText('Review verifications'));
    await user.click(within(form).getByRole('button', { name: 'Send invitation' }));
    expect(await screen.findByText(/Invitation sent/)).toBeTruthy();
    expect(calls.find((c) => c.key === 'POST /admin/admins').body).toEqual({
      name: 'Vic Reviewer',
      email: 'vic@x.dev',
      permissions: [PERMISSIONS.VERIFICATION_REVIEW],
    });
  });
});
