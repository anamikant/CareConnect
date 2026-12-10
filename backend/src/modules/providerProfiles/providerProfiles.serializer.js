import { DEFAULT_CURRENCY } from '@careconnect/shared';
import { dateOnly, decimal, hhmm, json } from '../../core/utils/rows.js';

/** Fields (and child lists) a provider profile needs before it counts as complete. */
const REQUIRED_COLUMNS = {
  dateOfBirth: 'date_of_birth',
  headline: 'headline',
  bio: 'bio',
  experienceYears: 'experience_years',
  hourlyRate: 'hourly_rate',
  addressLine1: 'address_line1',
  city: 'city',
  state: 'state',
  postalCode: 'postal_code',
  latitude: 'latitude',
  maxTravelKm: 'max_travel_km',
};
const REQUIRED_LISTS = ['specializations', 'serviceTypes', 'languages', 'availability'];

export function missingProviderFields(row, children) {
  if (!row) return [...Object.keys(REQUIRED_COLUMNS), ...REQUIRED_LISTS];
  const missing = Object.entries(REQUIRED_COLUMNS)
    .filter(([, column]) => row[column] === null || row[column] === undefined || row[column] === '')
    .map(([field]) => (field === 'latitude' ? 'location' : field));
  for (const list of REQUIRED_LISTS) if (!children?.[list]?.length) missing.push(list);
  return missing;
}

export function slotDto(row) {
  return {
    dayOfWeek: row.day_of_week,
    startTime: hhmm(row.start_time),
    endTime: hhmm(row.end_time),
  };
}

export function ratingOf(row) {
  const count = row.rating_count ?? 0;
  return { average: count ? Math.round((row.rating_sum / count) * 10) / 10 : null, count };
}

/** The provider's own view (also used by admins). */
export function toProviderSelf(row, children, { photoUrl = null } = {}) {
  const missing = missingProviderFields(row, children);
  if (!row)
    return {
      exists: false,
      isComplete: false,
      missingFields: missing,
      verificationStatus: 'unsubmitted',
    };
  return {
    exists: true,
    id: row.id,
    userId: row.user_id,
    name: row.user_name,
    dateOfBirth: dateOnly(row.date_of_birth),
    gender: row.gender,
    headline: row.headline,
    bio: row.bio,
    professionalBackground: row.professional_background,
    experienceYears: row.experience_years,
    workHistory: json(row.work_history, []),
    qualifications: json(row.qualifications, []),
    certifications: json(row.certifications, []),
    hourlyRate: row.hourly_rate,
    currency: row.currency ?? DEFAULT_CURRENCY,
    isAvailable: Boolean(row.is_available),
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    latitude: decimal(row.latitude),
    longitude: decimal(row.longitude),
    maxTravelKm: row.max_travel_km,
    specializations: children.specializations,
    serviceTypes: children.serviceTypes,
    languages: children.languages,
    availability: children.availability,
    photoUrl,
    verificationStatus: row.verification_status,
    verificationExpiresAt: row.verification_expires_at,
    rating: ratingOf(row),
    isComplete: missing.length === 0,
    missingFields: missing,
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
  };
}

/**
 * What seekers see (plan §7, fixes D5): no phone, email, street address, postal code, date of
 * birth or exact coordinates. `distanceKm` is added by discovery.
 */
export function toProviderPublic(row, children, { photoUrl = null } = {}) {
  return {
    id: row.id,
    name: row.user_name,
    photoUrl,
    headline: row.headline,
    bio: row.bio,
    professionalBackground: row.professional_background,
    experienceYears: row.experience_years,
    gender: row.gender,
    workHistory: json(row.work_history, []).map(({ employer, role, from, to }) => ({
      employer,
      role,
      from,
      to,
    })),
    qualifications: json(row.qualifications, []),
    certifications: json(row.certifications, []),
    hourlyRate: row.hourly_rate,
    currency: row.currency ?? DEFAULT_CURRENCY,
    isAvailable: Boolean(row.is_available),
    city: row.city,
    state: row.state,
    maxTravelKm: row.max_travel_km,
    specializations: children.specializations,
    serviceTypes: children.serviceTypes,
    languages: children.languages,
    availability: children.availability,
    verified: row.verification_status === 'approved',
    rating: ratingOf(row),
  };
}
