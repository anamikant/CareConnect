import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COMPLETE_PROFILES, PROVIDER, renderApp, SEEKER, stubFetch } from '../../test/render.jsx';

const booking = (overrides) => ({
  id: 9,
  bookingNumber: 'CC-2026-000009',
  status: 'completed',
  paymentStatus: 'paid',
  viewerRole: 'seeker',
  startDate: '2026-12-01',
  endDate: '2026-12-05',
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
  version: 3,
  ...overrides,
});

const review = {
  id: 4,
  bookingId: 9,
  providerProfileId: 5,
  rating: 4,
  comment: 'Lovely',
  createdAt: '2026-12-06T10:00:00Z',
};

describe('booking review', () => {
  it('lets the seeker rate a completed booking once', async () => {
    let saved = null;
    const calls = stubFetch({
      ...COMPLETE_PROFILES,
      'GET /bookings/9': { json: { data: booking() } },
      'GET /bookings/9/events': { json: { data: [] } },
      'GET /bookings/9/review': () => ({ json: { data: saved } }),
      'POST /bookings/9/review': () => {
        saved = review;
        return { status: 201, json: { data: review } };
      },
    });
    const user = userEvent.setup();
    renderApp('/seeker/bookings/9', { user: SEEKER });
    const submit = await screen.findByRole('button', { name: 'Submit review' });
    await user.click(submit);
    expect(await screen.findByText('Choose 1 to 5 stars')).toBeTruthy();

    await user.click(screen.getByLabelText('4 stars'));
    await user.type(screen.getByLabelText(/Comment/), 'Lovely');
    await user.click(submit);
    expect(await screen.findByText(/Reviewed/)).toBeTruthy();
    expect(calls.find((call) => call.key === 'POST /bookings/9/review').body).toEqual({
      rating: 4,
      comment: 'Lovely',
    });
  });

  it('shows the provider a waiting message instead of a form', async () => {
    stubFetch({
      ...COMPLETE_PROFILES,
      'GET /bookings/9': { json: { data: booking({ viewerRole: 'provider' }) } },
      'GET /bookings/9/events': { json: { data: [] } },
      'GET /bookings/9/review': { json: { data: null } },
    });
    renderApp('/provider/bookings/9', { user: PROVIDER });
    expect(await screen.findByText('The family has not left a review yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit review' })).toBeNull();
  });
});

describe('my reviews', () => {
  it('lists the seeker reviews and flags hidden ones', async () => {
    stubFetch({
      ...COMPLETE_PROFILES,
      'GET /reviews/mine': {
        json: { data: [review, { ...review, id: 5, comment: 'Late', hidden: true }], meta: {} },
      },
    });
    renderApp('/seeker/reviews', { user: SEEKER });
    await waitFor(() => expect(screen.getByText('Lovely')).toBeTruthy());
    expect(screen.getByText('Hidden by moderators')).toBeTruthy();
  });
});
