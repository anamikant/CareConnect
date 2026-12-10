import { SPECIALIZATIONS } from '@careconnect/shared';

/**
 * Pure mapping rules from the legacy CareConnect tables (`users`, `careproviders`, `bookings`,
 * `reviews`) to the new schema (plan §10 step 4). No I/O here, so the rules are unit-tested.
 */

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const trimTo = (value, max) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, max) : null;
};

/** A bcrypt hash carries over unchanged (passwords keep working); anything else does not. */
export function isBcryptHash(hash) {
  return typeof hash === 'string' && BCRYPT_HASH.test(hash);
}

export function mapRole(role) {
  const value = String(role ?? '')
    .trim()
    .toLowerCase();
  if (value === 'admin') return 'admin';
  if (['provider', 'caregiver', 'careprovider'].includes(value)) return 'provider';
  return 'seeker';
}

/** Indian numbers become +91XXXXXXXXXX; anything that is not clearly a phone number is dropped. */
export function normalizePhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/[^\d+]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  const local = digits.replace(/^\+/, '').replace(/^0+/, '');
  if (/^[6-9]\d{9}$/.test(local)) return `+91${local}`;
  if (/^91[6-9]\d{9}$/.test(local)) return `+${local}`;
  return null;
}

/** Decimal rupees (legacy DECIMAL(10,2)) → integer paise. */
export function rupeesToPaise(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) : null;
}

/** "Elderly Care" → "elderly_care" when that is a known specialization code. */
export function mapSpecializations(...texts) {
  const codes = new Set();
  for (const text of texts) {
    for (const part of String(text ?? '').split(/[,/;]/)) {
      const code = part
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
      if (SPECIALIZATIONS.includes(code)) codes.add(code);
    }
  }
  return [...codes];
}

export function mapUser(row) {
  return {
    email: String(row.email).trim().toLowerCase(),
    name: (trimTo(row.name, 80) ?? 'CareConnect member').padEnd(2, '.'),
    phone: normalizePhone(row.phone),
    role: mapRole(row.role),
    keepsPassword: isBcryptHash(row.password_hash),
    createdAt: row.created_at ?? null,
  };
}

/**
 * A provider profile starts unverified and without a location: the provider must finish the
 * profile and verify again before appearing in search (legacy verification is not trusted).
 */
export function mapProviderProfile(row) {
  const specialization = trimTo(row.specialization, 120);
  const headline = trimTo(specialization ?? row.category, 120);
  return {
    headline: headline && headline.length >= 5 ? headline : null,
    bio: trimTo(row.description, 3000),
    experience_years: Number.isInteger(row.experience_years)
      ? clamp(row.experience_years, 0, 60)
      : null,
    hourly_rate: rupeesToPaise(row.hourly_rate),
    max_travel_km: Number.isInteger(row.service_radius_km)
      ? clamp(row.service_radius_km, 1, 200)
      : 10,
    address_line1: trimTo(row.address, 120),
    verification_status: 'unsubmitted',
    specializations: mapSpecializations(row.specialization, row.category),
  };
}

/** Old bookings become history: `completed` stays completed, every other status is cancelled. */
export function mapBooking(row, { providerRate }) {
  const start = new Date(row.start_date);
  const end = new Date(row.end_date);
  const valid = Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && end >= start;
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endDay = valid ? Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) : 0;
  const durationDays = valid ? clamp(Math.round((endDay - startDay) / DAY_MS) + 1, 1, 365) : 1;
  const spanHours = valid ? (end - start) / 3_600_000 : 0;
  const hoursPerDay = clamp(Math.round(spanHours / durationDays) || 1, 1, 24);
  const hourlyRate = providerRate ?? 0;
  const status = row.status === 'completed' ? 'completed' : 'cancelled';
  return {
    startDate: new Date(startDay).toISOString().slice(0, 10),
    endDate: new Date(startDay + (durationDays - 1) * DAY_MS).toISOString().slice(0, 10),
    durationDays,
    hoursPerDay,
    hourlyRate,
    totalAmount: rupeesToPaise(row.total_amount) ?? hourlyRate * hoursPerDay * durationDays,
    status,
    legacyStatus: row.status ?? 'pending',
    description: trimTo(row.special_instructions, 2000) ?? 'Imported from the previous system.',
    serviceAddress: trimTo(row.service_address, 120),
    createdAt: row.created_at ?? null,
  };
}

export function mapReview(row) {
  const rating = Number(row.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  return { rating, comment: trimTo(row.comment, 1000), createdAt: row.created_at ?? null };
}
