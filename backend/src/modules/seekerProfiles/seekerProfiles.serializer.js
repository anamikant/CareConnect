import { dateOnly, decimal, json } from '../../core/utils/rows.js';

/** Fields a seeker profile needs before it counts as complete. */
export const SEEKER_REQUIRED = {
  dateOfBirth: 'date_of_birth',
  addressLine1: 'address_line1',
  city: 'city',
  state: 'state',
  postalCode: 'postal_code',
  latitude: 'latitude',
  longitude: 'longitude',
  careLevel: 'care_level',
  needsDescription: 'needs_description',
  emergencyContactName: 'emergency_contact_name',
  emergencyContactRelation: 'emergency_contact_relation',
  emergencyContactPhone: 'emergency_contact_phone',
};

export function missingSeekerFields(row) {
  if (!row) return Object.keys(SEEKER_REQUIRED);
  return Object.entries(SEEKER_REQUIRED)
    .filter(([, column]) => row[column] === null || row[column] === undefined || row[column] === '')
    .map(([field]) => field);
}

/** The seeker's own view (and the admin view). `photoUrl` is a short-lived signed URL. */
export function toSeekerSelf(row, { photoUrl = null } = {}) {
  const missing = missingSeekerFields(row);
  if (!row) {
    return {
      exists: false,
      isComplete: false,
      missingFields: missing,
      verificationStatus: 'unsubmitted',
    };
  }
  return {
    exists: true,
    id: row.id,
    userId: row.user_id,
    dateOfBirth: dateOnly(row.date_of_birth),
    gender: row.gender,
    occupation: row.occupation,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    latitude: decimal(row.latitude),
    longitude: decimal(row.longitude),
    careLevel: row.care_level,
    currentSituation: row.current_situation,
    needsDescription: row.needs_description,
    assistanceTypes: json(row.assistance_types, []),
    supportRequirements: json(row.support_requirements, []),
    emergencyContact: row.emergency_contact_name
      ? {
          name: row.emergency_contact_name,
          relation: row.emergency_contact_relation,
          phone: row.emergency_contact_phone,
        }
      : null,
    photoUrl,
    verificationStatus: row.verification_status,
    isComplete: missing.length === 0,
    missingFields: missing,
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
  };
}

/** What a provider sees about a seeker before a booking is confirmed (plan §7). */
export function toSeekerSummary(row) {
  if (!row) return null;
  return {
    city: row.city,
    careLevel: row.care_level,
    assistanceTypes: json(row.assistance_types, []),
    needsDescription: row.needs_description,
    verificationStatus: row.verification_status,
  };
}
