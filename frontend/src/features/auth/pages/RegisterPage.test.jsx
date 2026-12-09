import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, stubFetch } from '../../../test/render.jsx';

describe('registration form', () => {
  it('validates the email inline without calling the API', async () => {
    const calls = stubFetch({});
    const user = userEvent.setup();
    renderApp('/register');
    await user.type(await screen.findByLabelText(/Email address/), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('walks email → code → details and validates each step', async () => {
    const calls = stubFetch({
      'POST /auth/register/start': { status: 202, json: { data: { message: 'ok' } } },
      'POST /auth/register/verify': {
        json: { data: { registrationToken: 'tok-123-abcdefghijklmnopqrstuvwxyz' } },
      },
      'POST /auth/register/complete': {
        status: 201,
        json: {
          data: {
            user: {
              id: 9,
              name: 'Asha Rao',
              email: 'asha@x.dev',
              phone: '+919876543210',
              role: 'seeker',
              status: 'active',
            },
          },
        },
      },
    });
    const user = userEvent.setup();
    const { router } = renderApp('/register');

    await user.type(await screen.findByLabelText(/Email address/), 'Asha@X.dev');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByText(/We sent a 6-digit code/)).toBeTruthy();
    expect(calls[0]).toEqual({ key: 'POST /auth/register/start', body: { email: 'asha@x.dev' } });
    expect(screen.getByRole('button', { name: /Resend code in \d+s/ })).toBeTruthy();

    await user.type(screen.getByLabelText(/Verification code/), '12ab');
    await user.click(screen.getByRole('button', { name: 'Verify code' }));
    expect(await screen.findByText('Enter the 6-digit code')).toBeTruthy();
    await user.clear(screen.getByLabelText(/Verification code/));
    await user.type(screen.getByLabelText(/Verification code/), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify code' }));

    expect(await screen.findByLabelText(/Full name/)).toBeTruthy();
    await user.type(screen.getByLabelText(/Full name/), 'Asha Rao');
    await user.clear(screen.getByLabelText(/Mobile number/));
    await user.type(screen.getByLabelText(/Mobile number/), '98765');
    await user.type(screen.getByLabelText(/^Password/), 'short');
    await user.type(screen.getByLabelText(/Confirm password/), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Choose how you will use CareConnect')).toBeTruthy();
    expect(screen.getByText(/international format, e.g. \+919876543210/)).toBeTruthy();
    expect(screen.getByText('Password must be at least 8 characters')).toBeTruthy();
    expect(calls.filter((c) => c.key === 'POST /auth/register/complete')).toHaveLength(0);

    await user.click(screen.getByLabelText(/I need care/));
    await user.clear(screen.getByLabelText(/Mobile number/));
    await user.type(screen.getByLabelText(/Mobile number/), '+919876543210');
    await user.clear(screen.getByLabelText(/^Password/));
    await user.type(screen.getByLabelText(/^Password/), 'passw0rd1');
    await user.clear(screen.getByLabelText(/Confirm password/));
    await user.type(screen.getByLabelText(/Confirm password/), 'passw0rd1');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/seeker'));
    const complete = calls.find((c) => c.key === 'POST /auth/register/complete');
    expect(complete.body).toEqual({
      registrationToken: 'tok-123-abcdefghijklmnopqrstuvwxyz',
      name: 'Asha Rao',
      phone: '+919876543210',
      password: 'passw0rd1',
      role: 'seeker',
    });
  });

  it('shows server field errors inline', async () => {
    stubFetch({
      'POST /auth/register/start': {
        status: 400,
        json: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'bad',
            details: [{ path: 'body.email', message: 'Server says no' }],
          },
        },
      },
    });
    const user = userEvent.setup();
    renderApp('/register');
    await user.type(await screen.findByLabelText(/Email address/), 'ok@x.dev');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByText('Server says no')).toBeTruthy();
  });
});
