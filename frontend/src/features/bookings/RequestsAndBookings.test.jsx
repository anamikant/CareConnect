import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPLETE_PROFILES, PROVIDER, renderApp, SEEKER, stubFetch } from '../../test/render.jsx';

const provider = {
  id: 5,
  name: 'Pia Provider',
  headline: 'Nurse',
  hourlyRate: 45_000,
  verified: true,
  isAvailable: true,
  city: 'Delhi',
  state: 'Delhi',
  experienceYears: 8,
  maxTravelKm: 20,
  bio: 'Kind.',
  rating: { average: null, count: 0 },
  specializations: ['elderly_care', 'nursing'],
  serviceTypes: ['hourly'],
  languages: ['en'],
  availability: [],
  qualifications: [],
  certifications: [],
};

const booking = (overrides) => ({
  id: 9,
  bookingNumber: 'CC-2026-000009',
  status: 'pending_confirmation',
  paymentStatus: 'unpaid',
  viewerRole: 'seeker',
  startDate: '2026-12-20',
  endDate: '2026-12-24',
  durationDays: 5,
  hoursPerDay: 4,
  hourlyRate: 40_000,
  totalAmount: 800_000,
  serviceRequirements: ['elderly_care'],
  serviceCity: 'New Delhi',
  serviceAddress: null,
  contactRevealed: false,
  emergencyInstructions: null,
  seeker: { id: 1, name: 'Sita', phone: null },
  provider: { id: 2, profileId: 5, name: 'Pia', phone: null },
  openProposal: null,
  version: 0,
  ...overrides,
});

describe('send care request', () => {
  it('validates, sends rupees as paise and lands on the requests page', async () => {
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /providers/5': { json: { data: provider } },
      'GET /providers/5/reviews': { json: { data: [], meta: {} } },
      'POST /care-requests': { status: 201, json: { data: { id: 1, status: 'pending' } } },
      'GET /care-requests/sent': { json: { data: [], meta: {} } },
    });
    const user = userEvent.setup();
    const { router } = renderApp('/seeker/providers/5', { user: SEEKER });
    await user.click(await screen.findByRole('button', { name: 'Send care request' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/Describe the care you need/)).toBeTruthy();

    await user.type(
      screen.getByLabelText(/What do you need help with/),
      'Daily help with meals and walks.',
    );
    await user.type(screen.getByLabelText(/proposed rate/), '420');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/seeker/requests'));
    const sent = calls.find((call) => call.key === 'POST /care-requests').body;
    expect(sent).toMatchObject({
      providerProfileId: 5,
      proposedHourlyRate: 42_000,
      careTypes: ['elderly_care'],
      hoursPerDay: 4,
    });
  });
});

describe('received requests', () => {
  it('lets the provider accept with a countdown shown', async () => {
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /care-requests/received': {
        json: {
          data: [
            {
              id: 3,
              status: 'pending',
              startDate: '2026-12-20',
              durationDays: 2,
              hoursPerDay: 3,
              agreedHourlyRate: 45_000,
              estimatedTotal: 270_000,
              description: 'Night care',
              careTypes: ['elderly_care'],
              expiresAt: new Date(Date.now() + 5 * 3600_000).toISOString(),
              seeker: { id: 1, firstName: 'Sita', city: 'Delhi' },
              provider: { id: 2, profileId: 5, name: 'Pia' },
            },
          ],
          meta: {},
        },
      },
      'POST /care-requests/3/accept': {
        json: { data: { id: 3, status: 'accepted', bookingId: 9 } },
      },
    });
    const user = userEvent.setup();
    renderApp('/provider/requests', { user: PROVIDER });
    expect(await screen.findByText('Sita · Delhi')).toBeTruthy();
    expect(screen.getByText(/Expires in 4h 5\dm|Expires in 5h 00m/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() =>
      expect(calls.some((call) => call.key === 'POST /care-requests/3/accept')).toBe(true),
    );
  });
});

describe('booking detail', () => {
  it('hides contact details before confirmation and offers the seeker Confirm', async () => {
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /bookings/9': { json: { data: booking() } },
      'GET /bookings/9/events': {
        json: {
          data: [{ id: 1, type: 'created', actorRole: 'provider', createdAt: '2026-12-10' }],
        },
      },
      'POST /bookings/9/confirm': { json: { data: booking({ status: 'confirmed' }) } },
    });
    const user = userEvent.setup();
    renderApp('/seeker/bookings/9', { user: SEEKER });
    expect(await screen.findByText(/shown once the booking is confirmed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start care' })).toBeNull();
    expect(await screen.findByText('Booking created')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() =>
      expect(calls.some((call) => call.key === 'POST /bookings/9/confirm')).toBe(true),
    );
  });

  it('shows contacts after confirmation; the provider can start or cancel with a reason', async () => {
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /bookings/9': {
        json: {
          data: booking({
            status: 'confirmed',
            viewerRole: 'provider',
            contactRevealed: true,
            seeker: { id: 1, name: 'Sita Seeker', phone: '+919800000001' },
            serviceAddress: { line1: '12 Janpath', city: 'New Delhi', postalCode: '110001' },
          }),
        },
      },
      'GET /bookings/9/events': { json: { data: [] } },
      'POST /bookings/9/cancel': { json: { data: booking({ status: 'cancelled' }) } },
    });
    const user = userEvent.setup();
    renderApp('/provider/bookings/9', { user: PROVIDER });
    expect(await screen.findByText('+919800000001')).toBeTruthy();
    expect(screen.getByText(/12 Janpath/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start care' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirm booking' })).toBeNull();

    await user.click(screen.getAllByRole('button', { name: 'Cancel booking' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(dialog.querySelector('button.bg-red-600'));
    expect(await screen.findByText('Give a reason (at least 3 characters)')).toBeTruthy();
    await user.type(screen.getByLabelText(/Reason/), 'Family emergency');
    await user.click(dialog.querySelector('button.bg-red-600'));
    await waitFor(() =>
      expect(calls.find((call) => call.key === 'POST /bookings/9/cancel')?.body).toEqual({
        reason: 'Family emergency',
      }),
    );
  });
});
