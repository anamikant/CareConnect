import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PROVIDER, renderApp, SEEKER, stubFetch } from '../../../test/render.jsx';

const SEEKER_REQUIRED = [
  'dateOfBirth',
  'addressLine1',
  'city',
  'state',
  'postalCode',
  'latitude',
  'careLevel',
  'needsDescription',
  'emergencyContact',
];
const PROVIDER_REQUIRED = [
  'dateOfBirth',
  'addressLine1',
  'city',
  'state',
  'postalCode',
  'latitude',
  'maxTravelKm',
  'headline',
  'bio',
  'experienceYears',
  'specializations',
  'serviceTypes',
  'languages',
  'hourlyRate',
  'availability',
];

/** A tiny in-memory profile server: PUT merges, GET reports what is still missing. */
function profileServer(path, required) {
  let profile = { exists: false };
  const view = () => {
    const missingFields = required.filter((key) => {
      const value = profile[key];
      return (
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && !value.length)
      );
    });
    return { ...profile, isComplete: missingFields.length === 0, missingFields };
  };
  const save = ({ body }) => {
    profile = { ...profile, ...body, exists: true };
    return { json: { data: view() } };
  };
  return {
    handlers: {
      [`GET ${path}`]: () => ({ json: { data: view() } }),
      [`PUT ${path}`]: save,
      'PUT /providers/me/availability': ({ body }) => save({ body: { availability: body.slots } }),
    },
    get profile() {
      return profile;
    },
  };
}

async function fillAddress(user) {
  await user.type(screen.getByLabelText(/Street address/), '12 MG Road');
  await user.type(screen.getByLabelText(/^City/), 'Bengaluru');
  await user.type(screen.getByLabelText(/^State/), 'Karnataka');
  await user.type(screen.getByLabelText(/PIN code/), '560001');
  await user.type(screen.getByLabelText('Latitude'), '12.97');
  await user.type(screen.getByLabelText('Longitude'), '77.59');
}

describe('onboarding', () => {
  it('sends a seeker with an incomplete profile to onboarding', async () => {
    stubFetch(profileServer('/seekers/me/profile', SEEKER_REQUIRED).handlers);
    const { router } = renderApp('/seeker', { user: SEEKER });
    expect(await screen.findByRole('heading', { name: 'Set up your profile' })).toBeTruthy();
    expect(router.state.location.pathname).toBe('/onboarding');
  });

  it('shows inline errors and does not save an invalid step', async () => {
    const calls = stubFetch(profileServer('/seekers/me/profile', SEEKER_REQUIRED).handlers);
    const user = userEvent.setup();
    renderApp('/onboarding', { user: SEEKER });
    await user.click(await screen.findByRole('button', { name: 'Save and continue' }));
    expect(await screen.findByText('Use the format YYYY-MM-DD')).toBeTruthy();
    expect(calls.filter((call) => call.key.startsWith('PUT'))).toHaveLength(0);
  });

  it('completes seeker onboarding and lands on the dashboard', async () => {
    const server = profileServer('/seekers/me/profile', SEEKER_REQUIRED);
    stubFetch(server.handlers);
    const user = userEvent.setup();
    const { router } = renderApp('/onboarding', { user: SEEKER });

    await user.type(await screen.findByLabelText(/Date of birth/), '1960-05-01');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await screen.findByLabelText(/Street address/);
    await fillAddress(user);
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await user.selectOptions(await screen.findByLabelText(/Level of care/), 'moderate');
    await user.type(
      screen.getByLabelText(/What care do you need/),
      'Help with meals and medicines every day',
    );
    await user.type(screen.getByLabelText(/^Name/), 'Ravi Rao');
    await user.type(screen.getByLabelText(/Relationship/), 'Son');
    await user.type(screen.getByLabelText(/^Phone/), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await user.click(await screen.findByRole('button', { name: 'Skip and finish' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/seeker'));
    expect(server.profile).toMatchObject({
      dateOfBirth: '1960-05-01',
      latitude: 12.97,
      careLevel: 'moderate',
    });
    expect(server.profile.emergencyContact.phone).toBe('+919876543210');
  });

  it('completes provider onboarding with rate and availability', async () => {
    const server = profileServer('/providers/me/profile', PROVIDER_REQUIRED);
    stubFetch(server.handlers);
    const user = userEvent.setup();
    const { router } = renderApp('/provider', { user: PROVIDER });

    await user.type(await screen.findByLabelText(/Date of birth/), '1990-01-15');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await screen.findByLabelText(/Street address/);
    await fillAddress(user);
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await user.type(await screen.findByLabelText(/Headline/), 'Certified elder-care nurse');
    await user.type(
      screen.getByLabelText(/About you/),
      'I have cared for elderly people at home for eight years.',
    );
    await user.type(screen.getByLabelText(/Years of experience/), '8');
    await user.click(screen.getAllByRole('checkbox')[0]);
    await user.click(screen.getByRole('checkbox', { name: 'Hourly' }));
    await user.click(screen.getByRole('checkbox', { name: 'English' }));
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    const rate = await screen.findByLabelText(/Hourly rate/);
    await user.type(rate, '20');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));
    expect(await screen.findByText('The hourly rate must be at least ₹50')).toBeTruthy();
    await user.clear(rate);
    await user.type(rate, '450');
    await user.click(screen.getByRole('button', { name: 'Weekdays 9:00–17:00' }));
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await user.click(await screen.findByRole('button', { name: 'Skip and finish' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/provider'));
    expect(server.profile.hourlyRate).toBe(45000);
    expect(server.profile.availability).toHaveLength(5);
  });
});
