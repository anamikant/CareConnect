import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, SEEKER, stubFetch } from '../../../test/render.jsx';

const PROFILE = {
  'GET /seekers/me/profile': {
    json: {
      data: {
        exists: true,
        isComplete: true,
        missingFields: [],
        latitude: 12.97,
        longitude: 77.59,
        city: 'Bengaluru',
      },
    },
  },
};
const provider = (id, overrides = {}) => ({
  id,
  name: `Carer ${id}`,
  headline: 'Elder-care nurse',
  hourlyRate: 45_000,
  distanceKm: 3.2,
  experienceYears: 8,
  city: 'Bengaluru',
  specializations: ['elderly_care'],
  rating: { average: 4.5, count: 2 },
  photoUrl: null,
  ...overrides,
});
const page = (items, meta = {}) => ({
  json: {
    data: items,
    meta: {
      page: 1,
      limit: 10,
      total: items.length,
      totalPages: 1,
      hasMore: false,
      radiusKm: 10,
      ...meta,
    },
  },
});

describe('provider search page', () => {
  it('searches around the seeker address and shows distance', async () => {
    const calls = stubFetch({ ...PROFILE, 'GET /providers/search': page([provider(1)]) });
    renderApp('/seeker/search', { user: SEEKER });
    expect(await screen.findByRole('link', { name: 'Carer 1' })).toBeTruthy();
    expect(screen.getByText('3.2 km away')).toBeTruthy();
    expect(screen.getByText('1 carer within 10 km')).toBeTruthy();
    const search = calls.find((call) => call.key === 'GET /providers/search');
    expect(search).toBeTruthy();
  });

  it('writes filters into the URL and sends rates in paise', async () => {
    const urls = [];
    stubFetch({
      ...PROFILE,
      'GET /providers/search': () => page([provider(1)]),
    });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input) => {
      urls.push(new URL(input instanceof Request ? input.url : input).search);
      return realFetch(input);
    };
    const user = userEvent.setup();
    const { router } = renderApp('/seeker/search', { user: SEEKER });
    await screen.findByRole('link', { name: 'Carer 1' });

    await user.selectOptions(screen.getByLabelText('Language'), 'hi');
    await user.type(screen.getByLabelText(/Min rate/), '300');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(router.state.location.search).toBe('?language=hi&minRate=300'));
    await waitFor(() =>
      expect(
        urls.some((search) => search.includes('minRate=30000') && search.includes('language=hi')),
      ).toBe(true),
    );
  });

  it('reloads a shared search from the URL', async () => {
    const urls = [];
    stubFetch({ ...PROFILE, 'GET /providers/search': page([], { total: 0 }) });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input) => {
      urls.push(new URL(input instanceof Request ? input.url : input).search);
      return realFetch(input);
    };
    renderApp('/seeker/search?lat=19.07&lng=72.87&specialization=dementia_care&page=2', {
      user: SEEKER,
    });
    expect(await screen.findByText('No carers found')).toBeTruthy();
    expect(screen.getByLabelText('Specialization').value).toBe('dementia_care');
    expect(
      urls.some(
        (s) =>
          s.includes('lat=19.07') &&
          s.includes('specialization=dementia_care') &&
          s.includes('page=2'),
      ),
    ).toBe(true);
  });

  it('shows an error state with a retry', async () => {
    stubFetch({
      ...PROFILE,
      'GET /providers/search': {
        status: 500,
        json: { error: { code: 'INTERNAL', message: 'Something broke' } },
      },
    });
    renderApp('/seeker/search', { user: SEEKER });
    expect(await screen.findByText('The search failed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('asks for an address when the profile has no location', async () => {
    stubFetch({
      'GET /seekers/me/profile': {
        json: { data: { exists: true, isComplete: true, missingFields: [], latitude: null } },
      },
    });
    renderApp('/seeker/search', { user: SEEKER });
    expect(await screen.findByText('Add your address first')).toBeTruthy();
  });
});

describe('provider public page', () => {
  it('shows the profile, rating and a care request button', async () => {
    stubFetch({
      ...PROFILE,
      'GET /providers/5': {
        json: {
          data: {
            ...provider(5),
            verified: true,
            isAvailable: true,
            state: 'Karnataka',
            maxTravelKm: 15,
            bio: 'Kind and patient.',
            serviceTypes: ['hourly'],
            languages: ['en'],
            availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }],
            qualifications: [],
            certifications: [],
          },
        },
      },
      'GET /providers/5/reviews': {
        json: {
          data: [{ id: 1, rating: 5, comment: 'Wonderful', createdAt: '2026-12-01' }],
          meta: {},
        },
      },
    });
    renderApp('/seeker/providers/5', { user: SEEKER });
    expect(await screen.findByRole('heading', { name: 'Carer 5' })).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByLabelText('Rated 4.5 out of 5')).toBeTruthy();
    expect(await screen.findByText('Wonderful')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Send care request' }).getAttribute('href')).toBe(
      '/seeker/requests/new?provider=5',
    );
  });
});
