import { datetime3, innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/**
 * Bookings (plan §6.8): the booking, its change proposals and its append-only event trail. The
 * foreign key from `bookings.request_id` to `care_requests` is added by the care requests
 * migration, which runs later.
 */

const STATUSES = ['pending_confirmation', 'confirmed', 'in_progress', 'completed', 'cancelled'];
const PAYMENT = ['unpaid', 'partially_paid', 'paid', 'refunded'];
const EVENT_TYPES = [
  'created',
  'confirmed',
  'started',
  'completed',
  'cancelled',
  'change_proposed',
  'change_accepted',
  'change_rejected',
  'requirements_updated',
  'payment_updated',
];

export async function up(knex) {
  await knex.schema.createTable('bookings', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.string('booking_number', 20).nullable().unique('bookings_number_unique');
    t.bigInteger('request_id').unsigned().notNullable().unique('bookings_request_unique');
    userFk(t, 'seeker_id');
    userFk(t, 'provider_id');
    t.bigInteger('provider_profile_id').unsigned().notNullable();
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('RESTRICT');
    t.date('start_date').notNullable();
    t.date('end_date').notNullable();
    t.smallint('duration_days').unsigned().notNullable();
    t.tinyint('hours_per_day').unsigned().notNullable();
    t.json('schedule').nullable();
    t.integer('hourly_rate').unsigned().notNullable();
    t.integer('total_amount').unsigned().notNullable();
    t.specificType('currency', 'CHAR(3)').notNullable().defaultTo('INR');
    t.text('description').nullable();
    t.json('service_requirements').nullable();
    t.string('service_address_line1', 120).nullable();
    t.string('service_address_line2', 120).nullable();
    t.string('service_city', 80).nullable();
    t.string('service_state', 80).nullable();
    t.string('service_postal_code', 12).nullable();
    t.decimal('service_latitude', 9, 6).nullable();
    t.decimal('service_longitude', 9, 6).nullable();
    t.text('emergency_instructions').nullable();
    t.enu('status', STATUSES).notNullable().defaultTo('pending_confirmation');
    t.enu('payment_status', PAYMENT).notNullable().defaultTo('unpaid');
    userFk(t, 'cancelled_by', { nullable: true });
    t.string('cancel_reason', 500).nullable();
    datetime3(t, 'cancelled_at').nullable();
    t.integer('version').unsigned().notNullable().defaultTo(0);
    timestamps(knex, t);
    t.index(['seeker_id', 'status', 'created_at'], 'bookings_seeker_idx');
    t.index(['provider_id', 'status', 'created_at'], 'bookings_provider_idx');
    t.index(['status', 'created_at'], 'bookings_status_idx');
  });
  await knex.raw(
    'ALTER TABLE bookings ADD CONSTRAINT bookings_hours_check CHECK (hours_per_day BETWEEN 1 AND 24), ADD CONSTRAINT bookings_days_check CHECK (duration_days >= 1)',
  );

  await knex.schema.createTable('booking_change_proposals', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.bigInteger('booking_id').unsigned().notNullable();
    t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
    userFk(t, 'proposed_by');
    t.json('changes').notNullable();
    t.enu('status', ['open', 'accepted', 'rejected', 'expired']).notNullable().defaultTo('open');
    datetime3(t, 'expires_at').notNullable();
    userFk(t, 'resolved_by', { nullable: true });
    datetime3(t, 'resolved_at').nullable();
    timestamps(knex, t);
    t.index(['booking_id', 'created_at'], 'proposals_booking_idx');
    t.index(['status', 'expires_at'], 'proposals_status_expiry_idx');
  });
  await knex.raw(
    "ALTER TABLE booking_change_proposals ADD COLUMN open_booking_key BIGINT UNSIGNED AS (IF(status = 'open', booking_id, NULL)) STORED, ADD UNIQUE INDEX proposals_one_open (open_booking_key)",
  );

  await knex.schema.createTable('booking_events', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.bigInteger('booking_id').unsigned().notNullable();
    t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
    userFk(t, 'actor_id', { nullable: true });
    t.string('actor_role', 16).nullable();
    t.enu('type', EVENT_TYPES).notNullable();
    t.string('from_status', 32).nullable();
    t.string('to_status', 32).nullable();
    t.json('diff').nullable();
    datetime3(t, 'created_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP(3)'));
    t.index(['booking_id', 'created_at'], 'booking_events_booking_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('booking_events');
  await knex.schema.dropTableIfExists('booking_change_proposals');
  await knex.schema.dropTableIfExists('bookings');
}
