import { ALL_PERMISSIONS, VERIFICATION_CONSENT } from '@careconnect/shared';
import bcrypt from 'bcryptjs';
import { ADMIN, DEMO_DOMAIN, DEMO_PASSWORD, PROVIDERS, SEEKERS, providerBio } from './demo/data.js';

/**
 * Demo data for local development and interviews (plan T6.2): a super admin, two verified seekers,
 * seven verified providers in Bengaluru, Mumbai and Delhi, one unverified provider, and one
 * completed booking with a review. Every account's password is `CareConnect123`.
 *
 * Runs once: if the demo admin already exists it does nothing. Refuses to run in production.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const point = ([lat, lng]) => `POINT(${lng} ${lat})`;

async function insertUser(trx, user, role, passwordHash, now) {
  const [id] = await trx('users').insert({
    email: user.email,
    name: user.name,
    phone: user.phone,
    password_hash: passwordHash,
    role,
    email_verified_at: now,
  });
  return id;
}

/** An approved verification whose files were already purged (demo rows carry no documents). */
function approvedVerification(userId, role, adminId, now) {
  return {
    user_id: userId,
    role,
    status: 'approved',
    document_type: 'pan',
    consent_version: VERIFICATION_CONSENT.version,
    consent_accepted_at: now,
    reviewed_by: adminId,
    reviewed_at: now,
    files_purged_at: now,
  };
}

async function insertSeeker(trx, seeker, ctx) {
  const userId = await insertUser(trx, seeker, 'seeker', ctx.passwordHash, ctx.now);
  const { assistance_types, support_requirements, ...profile } = seeker.profile;
  await trx('seeker_profiles').insert({
    user_id: userId,
    ...profile,
    assistance_types: JSON.stringify(assistance_types),
    support_requirements: JSON.stringify(support_requirements),
    verification_status: 'approved',
    completed_at: ctx.now,
  });
  await trx('verifications').insert(approvedVerification(userId, 'seeker', ctx.adminId, ctx.now));
  return userId;
}

async function insertProvider(trx, provider, ctx) {
  const verified = provider.verified !== false;
  const userId = await insertUser(trx, provider, 'provider', ctx.passwordHash, ctx.now);
  const [profileId] = await trx('provider_profiles').insert({
    user_id: userId,
    date_of_birth: '1985-01-15',
    gender: 'prefer_not_to_say',
    headline: provider.headline,
    bio: providerBio(provider),
    experience_years: provider.experience,
    work_history: JSON.stringify([]),
    qualifications: JSON.stringify([
      { title: 'Certificate in Caregiving', institution: 'Demo Institute of Care', year: 2015 },
    ]),
    certifications: JSON.stringify([
      { name: 'Basic Life Support', issuer: 'Demo Red Cross', year: 2024 },
    ]),
    hourly_rate: provider.rate,
    address_line1: `${provider.postal} Main Road`,
    city: provider.city,
    state: provider.state,
    postal_code: provider.postal,
    max_travel_km: provider.travel,
    verification_status: verified ? 'approved' : 'unsubmitted',
    verification_expires_at: verified ? new Date(ctx.now.getTime() + 365 * DAY_MS) : null,
    completed_at: ctx.now,
  });
  await trx.raw(
    "INSERT INTO provider_locations (provider_profile_id, location) VALUES (?, ST_GeomFromText(?, 4326, 'axis-order=long-lat'))",
    [profileId, point(provider.at)],
  );
  const codes = (table, list) =>
    trx(table).insert(list.map((code) => ({ provider_profile_id: profileId, code })));
  await codes('provider_specializations', provider.specializations);
  await codes('provider_service_types', provider.serviceTypes);
  await codes('provider_languages', provider.languages);
  await trx('provider_availability_slots').insert(
    provider.slots.map(([day, start, end]) => ({
      provider_profile_id: profileId,
      day_of_week: day,
      start_time: start,
      end_time: end,
    })),
  );
  if (verified) {
    await trx('verifications').insert(
      approvedVerification(userId, 'provider', ctx.adminId, ctx.now),
    );
  }
  return { userId, profileId, rate: provider.rate };
}

/** A finished booking two weeks ago, so the first provider shows a rating and booking history. */
async function insertCompletedBooking(trx, { seekerId, seeker, provider, now }) {
  const start = new Date(now.getTime() - 14 * DAY_MS);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = new Date(start.getTime() + 2 * DAY_MS).toISOString().slice(0, 10);
  const shape = { duration_days: 3, hours_per_day: 6 };
  const [requestId] = await trx('care_requests').insert({
    seeker_id: seekerId,
    provider_id: provider.userId,
    provider_profile_id: provider.profileId,
    start_date: startDate,
    ...shape,
    provider_rate_at_request: provider.rate,
    care_types: JSON.stringify(['post_surgery']),
    description: 'Help for my father for three days after his hip surgery.',
    service_city: seeker.profile.city,
    service_latitude: seeker.profile.latitude,
    service_longitude: seeker.profile.longitude,
    status: 'accepted',
    expires_at: new Date(start.getTime() - DAY_MS),
    responded_at: new Date(start.getTime() - 2 * DAY_MS),
  });
  const [bookingId] = await trx('bookings').insert({
    request_id: requestId,
    seeker_id: seekerId,
    provider_id: provider.userId,
    provider_profile_id: provider.profileId,
    start_date: startDate,
    end_date: endDate,
    ...shape,
    hourly_rate: provider.rate,
    total_amount: provider.rate * shape.duration_days * shape.hours_per_day,
    description: 'Post-surgery support: mobility, medication reminders and meals.',
    service_address_line1: seeker.profile.address_line1,
    service_city: seeker.profile.city,
    service_state: seeker.profile.state,
    service_postal_code: seeker.profile.postal_code,
    service_latitude: seeker.profile.latitude,
    service_longitude: seeker.profile.longitude,
    status: 'completed',
    payment_status: 'paid',
  });
  await trx('bookings')
    .where({ id: bookingId })
    .update({
      booking_number: trx.raw("CONCAT('CC-', YEAR(UTC_DATE()), '-', LPAD(id, 6, '0'))"),
    });
  await trx('care_requests').where({ id: requestId }).update({ booking_id: bookingId });
  const events = [
    ['created', null, 'pending_confirmation', seekerId, 'seeker'],
    ['confirmed', 'pending_confirmation', 'confirmed', seekerId, 'seeker'],
    ['started', 'confirmed', 'in_progress', provider.userId, 'provider'],
    ['completed', 'in_progress', 'completed', provider.userId, 'provider'],
  ];
  await trx('booking_events').insert(
    events.map(([type, from, to, actor, role]) => ({
      booking_id: bookingId,
      type,
      from_status: from,
      to_status: to,
      actor_id: actor,
      actor_role: role,
    })),
  );
  await trx('reviews').insert({
    booking_id: bookingId,
    seeker_id: seekerId,
    provider_id: provider.userId,
    provider_profile_id: provider.profileId,
    rating: 5,
    comment: 'Lakshmi was punctual, kind and very professional. Highly recommended.',
  });
  await trx('provider_profiles')
    .where({ id: provider.profileId })
    .update({ rating_sum: 5, rating_count: 1 });
}

export async function seed(knex) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The demo seed never runs in production.');
  }
  const existing = await knex('users').where({ email: ADMIN.email }).first('id');
  if (existing) {
    console.log(`demo seed: already present (accounts @${DEMO_DOMAIN}), nothing to do`);
    return;
  }

  const now = new Date();
  // Cost 10 keeps seeding quick; login accepts any bcrypt cost.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await knex.transaction(async (trx) => {
    const adminId = await insertUser(trx, ADMIN, 'admin', passwordHash, now);
    await trx('admin_permissions').insert(
      ALL_PERMISSIONS.map((permission) => ({ user_id: adminId, permission })),
    );
    const ctx = { passwordHash, now, adminId };

    const seekerIds = [];
    for (const seeker of SEEKERS) seekerIds.push(await insertSeeker(trx, seeker, ctx));
    const providers = [];
    for (const provider of PROVIDERS) providers.push(await insertProvider(trx, provider, ctx));

    await insertCompletedBooking(trx, {
      seekerId: seekerIds[0],
      seeker: SEEKERS[0],
      provider: providers[0],
      now,
    });
  });

  console.log(
    `demo seed: created 1 admin, ${SEEKERS.length} seekers and ${PROVIDERS.length} providers ` +
      `(emails @${DEMO_DOMAIN}, password ${DEMO_PASSWORD})`,
  );
}
