import { VERIFICATION_CONSENT } from '@careconnect/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  adminWith,
  COMPLETE_PROFILES,
  PROVIDER,
  renderApp,
  SEEKER,
  stubFetch,
} from '../../../test/render.jsx';

const mine = (overrides) => ({
  'GET /verification/me': {
    json: {
      data: {
        status: 'unsubmitted',
        latest: null,
        canSubmit: true,
        profileComplete: true,
        consent: VERIFICATION_CONSENT,
        retentionDays: 90,
        ...overrides,
      },
    },
  },
});

describe('member verification page', () => {
  it.each([
    [{ status: 'pending', canSubmit: false }, 'Verification in review'],
    [
      { status: 'approved', canSubmit: false, expiresAt: '2027-12-10T00:00:00Z' },
      'Your identity is verified',
    ],
    [
      {
        status: 'rejected',
        latest: { decisionReason: 'Blurred photo', submittedAt: '2026-12-01' },
      },
      'Verification not approved',
    ],
  ])('shows the %o banner', async (state, title) => {
    stubFetch({ ...COMPLETE_PROFILES, ...mine(state) });
    renderApp('/seeker/verification', { user: SEEKER });
    expect(await screen.findByText(title)).toBeTruthy();
    if (state.status === 'rejected') expect(screen.getByText(/Blurred photo/)).toBeTruthy();
    expect(Boolean(screen.queryByRole('button', { name: 'Submit for review' }))).toBe(
      state.canSubmit !== false,
    );
  });

  it('validates the form before uploading anything', async () => {
    const calls = stubFetch({ ...COMPLETE_PROFILES, ...mine() });
    const user = userEvent.setup();
    renderApp('/provider/verification', { user: PROVIDER });
    await user.click(await screen.findByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByText('Choose a document type')).toBeTruthy();
    expect(screen.getByText('You must give your consent')).toBeTruthy();

    await user.selectOptions(screen.getByLabelText(/Document type/), 'aadhaar_masked');
    await user.type(screen.getByLabelText(/Masked Aadhaar/), '123456789012');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByText(/Never enter the full Aadhaar/)).toBeTruthy();
    expect(calls.filter((call) => call.key === 'POST /verification')).toHaveLength(0);
  });
});

describe('admin verification review', () => {
  const detail = {
    id: 7,
    status: 'pending',
    role: 'provider',
    documentType: 'pan',
    maskedAadhaar: null,
    submittedAt: '2026-12-09T10:00:00Z',
    faceMatch: { advisory: true, similarity: 91.5, error: null },
    files: { document: true, livePhoto: true, documentFormat: 'image', purgedAt: null },
    review: {},
    user: { id: 2, name: 'Pia Provider', email: 'p@x.dev' },
    profile: { dateOfBirth: '1990-01-01', city: 'Pune' },
    previousSubmissions: 0,
  };

  it('labels the face match as advisory and requires a reason to reject', async () => {
    const calls = stubFetch({
      'GET /admin/verifications/7': { json: { data: detail } },
      'GET /admin/verifications/7/files/document': {
        json: { data: { url: '/doc.png', expiresInSeconds: 300 } },
      },
      'GET /admin/verifications/7/files/livePhoto': {
        json: { data: { url: '/me.png', expiresInSeconds: 300 } },
      },
      'POST /admin/verifications/7/decision': { json: { data: { id: 7, status: 'approved' } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/verifications/7', { user: adminWith(['verification.review']) });
    expect(await screen.findByText('Face match (advisory)')).toBeTruthy();
    expect(screen.getByText(/Similarity 91.5%/)).toBeTruthy();
    expect(await screen.findByAltText('Live photo')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Give a reason so the user knows what to fix')).toBeTruthy();
    expect(calls.some((call) => call.key === 'POST /admin/verifications/7/decision')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(
        calls.find((call) => call.key === 'POST /admin/verifications/7/decision')?.body,
      ).toEqual({
        decision: 'approved',
      }),
    );
  });

  it('keeps admins without verification.review out of the queue', async () => {
    stubFetch({});
    const { router } = renderApp('/admin/verifications', { user: adminWith(['users.read']) });
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(screen.queryByRole('link', { name: 'Verifications' })).toBeNull();
  });
});
