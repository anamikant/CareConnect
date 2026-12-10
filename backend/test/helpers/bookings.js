import { withTransaction } from '../../src/db/withTransaction.js';
import { registerUser } from './auth.js';
import { completeProvider } from './profiles.js';

let fakeRequestId = 900_000;
export const today = () => new Date().toISOString().slice(0, 10);
export const daysFromNow = (days) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/**
 * A seeker, a provider and a booking in `pending_confirmation`, created exactly as the accept
 * transaction does (bookings.createFromAcceptedRequest).
 */
export async function createBooking(
  ctx,
  { startDate = today(), rate = 40_000, hours = 4, days = 5 } = {},
) {
  const seeker = await registerUser(ctx, { role: 'seeker', name: 'Sita Seeker' });
  const provider = await registerUser(ctx, { role: 'provider', name: 'Pia Provider' });
  const profile = await completeProvider(provider.agent);
  fakeRequestId += 1;
  const row = await withTransaction(ctx.db, (trx) =>
    ctx.modules.bookings.service.createFromAcceptedRequest(
      {
        id: fakeRequestId,
        seeker_id: seeker.user.id,
        provider_id: provider.user.id,
        provider_profile_id: profile.id,
        start_date: startDate,
        duration_days: days,
        hours_per_day: hours,
        proposed_hourly_rate: rate,
        provider_rate_at_request: 45_000,
        care_types: JSON.stringify(['elderly_care']),
        description: 'Help for my mother',
        service_address_line1: '12 Janpath',
        service_city: 'New Delhi',
        service_state: 'Delhi',
        service_postal_code: '110001',
        service_latitude: 28.6139,
        service_longitude: 77.209,
      },
      trx,
    ),
  );
  return { seeker, provider, booking: row, url: `/api/v1/bookings/${row.id}` };
}
