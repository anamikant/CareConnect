#!/usr/bin/env node
/**
 * One-off import from the legacy CareConnect database (plan §10 step 4). Optional.
 *
 *   npm run migrate:legacy -w @careconnect/backend -- --source-db careconnect_legacy [--dry-run]
 *
 * Restore the old dump into its own database first (MySQL 8 needs the MariaDB collation
 * replaced, see README "Importing legacy data"). The source is read with the same host and
 * migration credentials unless LEGACY_DB_HOST, LEGACY_DB_PORT, LEGACY_DB_USER and
 * LEGACY_DB_PASSWORD say otherwise. Everything is written in one transaction (rolled back with
 * --dry-run). Running it again skips users whose email exists and bookings already imported.
 *
 * - users: bcrypt hashes carry over, so passwords keep working; others get an unusable password
 *   (the person uses "Forgot password"). Legacy admins receive every admin permission.
 * - careproviders → provider_profiles, unverified and without a location: providers finish their
 *   profile and verify again before they are searchable.
 * - bookings → `completed` or `cancelled` history, each with a synthetic accepted care request.
 * - reviews on imported completed bookings, with the provider rating aggregate updated.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { ALL_PERMISSIONS } from '@careconnect/shared';
import bcrypt from 'bcryptjs';
import knex from 'knex';
import knexfile from '../knexfile.js';
import { buildConnection } from '../src/db/connection.js';
import { mapBooking, mapProviderProfile, mapReview, mapUser } from './legacy/mapLegacy.js';

const { values } = parseArgs({
  options: { 'source-db': { type: 'string' }, 'dry-run': { type: 'boolean', default: false } },
});
const sourceDb = values['source-db'];
if (!sourceDb || !/^[\w$]{1,64}$/.test(sourceDb)) {
  console.error('migrate-legacy: pass --source-db <legacy database name>');
  process.exit(1);
}

const env = process.env;
const targetConfig = knexfile[env.NODE_ENV === 'production' ? 'production' : 'development'];
const target = knex(targetConfig);
const source = knex({
  client: 'mysql2',
  connection: buildConnection({
    host: env.LEGACY_DB_HOST || targetConfig.connection.host,
    port: Number(env.LEGACY_DB_PORT || targetConfig.connection.port),
    user: env.LEGACY_DB_USER || targetConfig.connection.user,
    password: env.LEGACY_DB_PASSWORD || targetConfig.connection.password,
    database: sourceDb,
    ssl: env.DB_SSL === 'true',
  }),
  pool: { min: 0, max: 1 },
});

const ROLLBACK = Symbol('dry-run');
const IMPORT_NOTE = 'Imported from the legacy system';
const stats = { users: 0, usersSkipped: 0, providers: 0, bookings: 0, reviews: 0, skipped: [] };
const skip = (message) => stats.skipped.push(message);

async function importUsers(trx, rows) {
  const ids = new Map(); // legacy user_id → { id, role }
  const unusable = await bcrypt.hash(randomBytes(32).toString('base64url'), 12);
  for (const row of rows) {
    const user = mapUser(row);
    const existing = await trx('users').where({ email: user.email }).first('id', 'role');
    if (existing) {
      stats.usersSkipped += 1;
      if (existing.role === user.role) ids.set(row.user_id, existing);
      else skip(`user ${row.user_id}: email exists with role ${existing.role}`);
      continue;
    }
    const phoneTaken = user.phone && (await trx('users').where({ phone: user.phone }).first('id'));
    const [id] = await trx('users').insert({
      email: user.email,
      name: user.name,
      phone: phoneTaken ? null : user.phone,
      password_hash: user.keepsPassword ? row.password_hash : unusable,
      role: user.role,
      email_verified_at: user.createdAt ?? new Date(),
      created_at: user.createdAt ?? new Date(),
    });
    if (!user.keepsPassword) skip(`user ${row.user_id}: password not bcrypt, reset required`);
    if (user.role === 'admin') {
      await trx('admin_permissions').insert(
        ALL_PERMISSIONS.map((permission) => ({ user_id: id, permission })),
      );
    }
    ids.set(row.user_id, { id, role: user.role });
    stats.users += 1;
  }
  return ids;
}

async function importProviders(trx, rows, users) {
  const profiles = new Map(); // legacy careproviders.id → { profileId, userId, rate }
  for (const row of rows) {
    const owner = users.get(row.created_by);
    if (!owner || owner.role !== 'provider') {
      skip(`careprovider ${row.id}: owner ${row.created_by} is not an imported provider`);
      continue;
    }
    const existing = await trx('provider_profiles').where({ user_id: owner.id }).first('id');
    const { specializations, ...profile } = mapProviderProfile(row);
    let profileId = existing?.id;
    if (!profileId) {
      [profileId] = await trx('provider_profiles').insert({ user_id: owner.id, ...profile });
      if (specializations.length) {
        await trx('provider_specializations').insert(
          specializations.map((code) => ({ provider_profile_id: profileId, code })),
        );
      }
      stats.providers += 1;
    }
    const rate = (await trx('provider_profiles').where({ id: profileId }).first('hourly_rate'))
      .hourly_rate;
    profiles.set(row.id, { profileId, userId: owner.id, rate });
  }
  return profiles;
}

async function importBooking(trx, row, { seeker, provider }) {
  const marker = `${IMPORT_NOTE} (booking ${row.id})`;
  const done = await trx('care_requests').where({ response_note: marker }).first('booking_id');
  if (done) return done.booking_id;
  const booking = mapBooking(row, { providerRate: provider.rate });
  const createdAt = booking.createdAt ?? new Date(`${booking.startDate}T00:00:00Z`);
  const [requestId] = await trx('care_requests').insert({
    seeker_id: seeker.id,
    provider_id: provider.userId,
    provider_profile_id: provider.profileId,
    start_date: booking.startDate,
    duration_days: booking.durationDays,
    hours_per_day: booking.hoursPerDay,
    provider_rate_at_request: booking.hourlyRate,
    description: booking.description,
    status: 'accepted',
    expires_at: createdAt,
    responded_at: createdAt,
    response_note: marker,
    created_at: createdAt,
  });
  const cancelled = booking.status === 'cancelled';
  const [bookingId] = await trx('bookings').insert({
    request_id: requestId,
    seeker_id: seeker.id,
    provider_id: provider.userId,
    provider_profile_id: provider.profileId,
    start_date: booking.startDate,
    end_date: booking.endDate,
    duration_days: booking.durationDays,
    hours_per_day: booking.hoursPerDay,
    hourly_rate: booking.hourlyRate,
    total_amount: booking.totalAmount,
    description: booking.description,
    service_address_line1: booking.serviceAddress,
    status: booking.status,
    cancel_reason: cancelled ? `${IMPORT_NOTE} (status ${booking.legacyStatus})` : null,
    cancelled_at: cancelled ? createdAt : null,
    created_at: createdAt,
  });
  await trx('bookings')
    .where({ id: bookingId })
    .update({
      booking_number: trx.raw("CONCAT('CC-', YEAR(created_at), '-', LPAD(id, 6, '0'))"),
    });
  await trx('care_requests').where({ id: requestId }).update({ booking_id: bookingId });
  await trx('booking_events').insert([
    { booking_id: bookingId, type: 'created', to_status: 'pending_confirmation' },
    {
      booking_id: bookingId,
      type: booking.status,
      to_status: booking.status,
      diff: JSON.stringify({ importedFrom: 'legacy', legacyStatus: booking.legacyStatus }),
    },
  ]);
  stats.bookings += 1;
  return bookingId;
}

async function importReviews(trx, rows, bookings) {
  for (const row of rows) {
    const booking = bookings.get(row.booking_id);
    const review = mapReview(row);
    if (!booking || booking.status !== 'completed' || !review) {
      skip(`review ${row.id}: booking ${row.booking_id} not imported as completed`);
      continue;
    }
    if (await trx('reviews').where({ booking_id: booking.id }).first('id')) continue;
    await trx('reviews').insert({
      booking_id: booking.id,
      seeker_id: booking.seekerId,
      provider_id: booking.providerId,
      provider_profile_id: booking.profileId,
      rating: review.rating,
      comment: review.comment,
      created_at: review.createdAt ?? new Date(),
    });
    await trx('provider_profiles')
      .where({ id: booking.profileId })
      .increment({ rating_sum: review.rating, rating_count: 1 });
    stats.reviews += 1;
  }
}

async function run(trx) {
  const users = await importUsers(trx, await source('users').orderBy('user_id'));
  const providers = await importProviders(trx, await source('careproviders').orderBy('id'), users);
  const bookings = new Map(); // legacy booking id → new booking facts (for reviews)
  for (const row of await source('bookings').orderBy('id')) {
    const seeker = users.get(row.seeker_id);
    const provider = providers.get(row.provider_id);
    if (!seeker || !provider) {
      skip(`booking ${row.id}: seeker or provider not imported`);
      continue;
    }
    const id = await importBooking(trx, row, { seeker, provider });
    const { status } = await trx('bookings').where({ id }).first('status');
    bookings.set(row.id, {
      id,
      status,
      seekerId: seeker.id,
      providerId: provider.userId,
      profileId: provider.profileId,
    });
  }
  await importReviews(trx, await source('reviews').orderBy('id'), bookings);
  if (values['dry-run']) throw ROLLBACK;
}

try {
  await target.transaction(run);
  console.log('migrate-legacy: committed', stats);
} catch (err) {
  if (err !== ROLLBACK) {
    console.error(`migrate-legacy: failed, nothing was written (${err.message})`);
    process.exitCode = 1;
  } else {
    console.log('migrate-legacy: dry run, rolled back', stats);
  }
} finally {
  await Promise.all([source.destroy(), target.destroy()]);
}
