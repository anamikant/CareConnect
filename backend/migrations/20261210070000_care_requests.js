import { datetime3, innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/**
 * Care requests (plan §6.7, A11): one open request per seeker/provider pair through the UNIQUE
 * generated `pending_pair_key`, expiry through the indexed `expires_at`, and the two-way link with
 * bookings (whose `request_id` foreign key is added here, now that this table exists).
 */
export async function up(knex) {
  await knex.schema.createTable('care_requests', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'seeker_id');
    userFk(t, 'provider_id');
    t.bigInteger('provider_profile_id').unsigned().notNullable();
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('RESTRICT');
    t.date('start_date').notNullable();
    t.smallint('duration_days').unsigned().notNullable();
    t.tinyint('hours_per_day').unsigned().notNullable();
    t.integer('proposed_hourly_rate').unsigned().nullable();
    t.integer('provider_rate_at_request').unsigned().notNullable();
    t.specificType('currency', 'CHAR(3)').notNullable().defaultTo('INR');
    t.json('care_types').nullable();
    t.text('description').notNullable();
    t.string('service_city', 80).nullable();
    t.decimal('service_latitude', 9, 6).nullable();
    t.decimal('service_longitude', 9, 6).nullable();
    t.enu('status', ['pending', 'accepted', 'rejected', 'cancelled', 'expired'])
      .notNullable()
      .defaultTo('pending');
    datetime3(t, 'expires_at').notNullable();
    datetime3(t, 'responded_at').nullable();
    t.string('response_note', 500).nullable();
    t.bigInteger('booking_id').unsigned().nullable();
    t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
    timestamps(knex, t);
    t.index(['provider_id', 'status', 'created_at'], 'care_requests_provider_idx');
    t.index(['seeker_id', 'status', 'created_at'], 'care_requests_seeker_idx');
    t.index(['status', 'expires_at'], 'care_requests_expiry_idx');
  });
  await knex.raw(
    "ALTER TABLE care_requests ADD COLUMN pending_pair_key VARCHAR(41) AS (IF(status = 'pending', CONCAT(seeker_id, ':', provider_id), NULL)) STORED, ADD UNIQUE INDEX care_requests_one_pending (pending_pair_key), ADD CONSTRAINT care_requests_hours_check CHECK (hours_per_day BETWEEN 1 AND 24)",
  );
  await knex.schema.alterTable('bookings', (t) => {
    t.foreign('request_id', 'bookings_request_fk').references('care_requests.id').onDelete('RESTRICT');
  });
}

export async function down(knex) {
  await knex.schema.alterTable('bookings', (t) => {
    t.dropForeign('request_id', 'bookings_request_fk');
  });
  await knex.schema.dropTableIfExists('care_requests');
}
