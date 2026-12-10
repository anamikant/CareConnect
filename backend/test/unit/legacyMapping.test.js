import { describe, expect, it } from 'vitest';
import {
  isBcryptHash,
  mapBooking,
  mapProviderProfile,
  mapReview,
  mapUser,
  normalizePhone,
} from '../../scripts/legacy/mapLegacy.js';

const HASH = '$2a$10$Zjxh9lQYrH3mBF9c43MO1e6ezJmvdagwX.OAKESAgrJ5kyK7rSdzm';

describe('legacy mapping', () => {
  it('keeps bcrypt hashes, lowercases emails and maps roles', () => {
    const user = mapUser({ email: ' Family@CareConnect.com ', name: 'A', role: 'provider' });
    expect(user).toMatchObject({ email: 'family@careconnect.com', name: 'A.', role: 'provider' });
    expect(isBcryptHash(HASH)).toBe(true);
    expect(isBcryptHash('plain-text')).toBe(false);
    expect(mapUser({ email: 'x@y.z', name: 'Xy', role: 'weird' }).role).toBe('seeker');
  });

  it('normalises Indian phone numbers and drops the rest', () => {
    expect(normalizePhone('098765 43210')).toBe('+919876543210');
    expect(normalizePhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizePhone('12345')).toBeNull();
  });

  it('maps provider rows to unverified profiles in paise', () => {
    const profile = mapProviderProfile({
      specialization: 'Elderly Care',
      hourly_rate: '20.00',
      experience_years: 5,
      service_radius_km: 500,
    });
    expect(profile).toMatchObject({
      headline: 'Elderly Care',
      hourly_rate: 2000,
      experience_years: 5,
      max_travel_km: 200,
      verification_status: 'unsubmitted',
      specializations: ['elderly_care'],
    });
  });

  it('turns bookings into completed or cancelled history', () => {
    const completed = mapBooking(
      {
        start_date: new Date('2026-01-05T09:00:00Z'),
        end_date: new Date('2026-01-07T17:00:00Z'),
        status: 'completed',
        total_amount: '1200.50',
      },
      { providerRate: 2000 },
    );
    expect(completed).toMatchObject({
      startDate: '2026-01-05',
      endDate: '2026-01-07',
      durationDays: 3,
      status: 'completed',
      totalAmount: 120050,
    });
    expect(completed.hoursPerDay).toBeGreaterThanOrEqual(1);
    expect(completed.hoursPerDay).toBeLessThanOrEqual(24);

    const pending = mapBooking(
      { start_date: '2026-02-01 10:00:00', end_date: '2026-02-01 12:00:00', status: 'pending' },
      { providerRate: 2000 },
    );
    expect(pending).toMatchObject({ status: 'cancelled', durationDays: 1, totalAmount: 4000 });
  });

  it('rejects reviews outside 1 to 5', () => {
    expect(mapReview({ rating: 6 })).toBeNull();
    expect(mapReview({ rating: 4, comment: ' ok ' })).toMatchObject({ rating: 4, comment: 'ok' });
  });
});
