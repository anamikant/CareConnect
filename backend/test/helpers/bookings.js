import { registerUser } from './auth.js';
import { completeProvider, seekerProfilePayload } from './profiles.js';

export const today = () => new Date().toISOString().slice(0, 10);
export const daysFromNow = (days) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** A seeker with a complete, verified profile (Delhi). */
export async function verifiedSeeker(ctx, overrides = {}) {
  const seeker = await registerUser(ctx, { role: 'seeker', name: 'Sita Seeker' });
  await seeker.agent
    .put('/api/v1/seekers/me/profile')
    .send(seekerProfilePayload(overrides))
    .expect(200);
  await ctx.modules.seekerProfiles.service.setVerificationStatus(seeker.user.id, 'approved');
  return seeker;
}

/** A provider with a complete, approved profile (Delhi); `profileId` is the provider profile id. */
export async function approvedProvider(ctx, overrides = {}) {
  const provider = await registerUser(ctx, { role: 'provider', name: 'Pia Provider' });
  const profile = await completeProvider(provider.agent, overrides);
  await ctx.modules.providerProfiles.service.setVerification(provider.user.id, {
    status: 'approved',
    expiresAt: new Date(Date.now() + 365 * 86_400_000),
  });
  return { ...provider, profileId: profile.id };
}

export function requestPayload(profileId, overrides = {}) {
  return {
    providerProfileId: profileId,
    startDate: today(),
    durationDays: 5,
    hoursPerDay: 4,
    careTypes: ['elderly_care'],
    description: 'Help for my mother after her operation.',
    ...overrides,
  };
}

/**
 * A seeker, a provider and a booking in `pending_confirmation`, created through the real flow:
 * care request, then the provider accepts it.
 */
export async function createBooking(
  ctx,
  { startDate = today(), rate = 40_000, hours = 4, days = 5 } = {},
) {
  const seeker = await verifiedSeeker(ctx);
  const provider = await approvedProvider(ctx);
  const request = await seeker.agent
    .post('/api/v1/care-requests')
    .send(
      requestPayload(provider.profileId, {
        startDate,
        hoursPerDay: hours,
        durationDays: days,
        proposedHourlyRate: rate,
      }),
    )
    .expect(201);
  const accepted = await provider.agent
    .post(`/api/v1/care-requests/${request.body.data.id}/accept`)
    .send({})
    .expect(200);
  const booking = await ctx.db('bookings').where({ id: accepted.body.data.bookingId }).first();
  return {
    seeker,
    provider,
    booking,
    request: accepted.body.data,
    url: `/api/v1/bookings/${booking.id}`,
  };
}
