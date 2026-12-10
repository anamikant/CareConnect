import { dateOnly, json } from '../../core/utils/rows.js';
import { firstName } from '../users/index.js';

/**
 * A request as one of its parties sees it. Before a booking is confirmed, the provider sees only
 * the seeker's first name, city and care needs (plan §7 contact reveal rule).
 */
export function toCareRequestDto(
  row,
  { viewerRole, seekerUser, providerUser, seekerSummary, providerProfile },
) {
  const now = Date.now();
  return {
    id: row.id,
    viewerRole,
    status:
      row.status === 'pending' && new Date(row.expires_at).getTime() <= now
        ? 'expired'
        : row.status,
    isExpired:
      row.status === 'expired' ||
      (row.status === 'pending' && new Date(row.expires_at).getTime() <= now),
    startDate: dateOnly(row.start_date),
    durationDays: row.duration_days,
    hoursPerDay: row.hours_per_day,
    proposedHourlyRate: row.proposed_hourly_rate,
    providerRateAtRequest: row.provider_rate_at_request,
    agreedHourlyRate: row.proposed_hourly_rate ?? row.provider_rate_at_request,
    estimatedTotal:
      (row.proposed_hourly_rate ?? row.provider_rate_at_request) *
      row.hours_per_day *
      row.duration_days,
    currency: row.currency,
    careTypes: json(row.care_types, []),
    description: row.description,
    serviceCity: row.service_city,
    expiresAt: row.expires_at,
    respondedAt: row.responded_at,
    responseNote: row.response_note,
    bookingId: row.booking_id,
    seeker: {
      id: row.seeker_id,
      firstName: firstName(seekerUser?.name ?? ''),
      ...(seekerSummary && {
        city: seekerSummary.city,
        careLevel: seekerSummary.careLevel,
        needsDescription: seekerSummary.needsDescription,
        verificationStatus: seekerSummary.verificationStatus,
      }),
    },
    provider: {
      id: row.provider_id,
      profileId: row.provider_profile_id,
      name: providerUser?.name ?? null,
      headline: providerProfile?.headline ?? null,
    },
    createdAt: row.created_at,
  };
}
