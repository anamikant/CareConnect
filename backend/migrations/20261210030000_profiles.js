import { datetime3, innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/**
 * Seeker and provider profiles (plan §6.4, §6.5): one profile per user (UNIQUE user_id, fixes
 * D10), provider child tables for filtering, and `provider_locations` with an SRID 4326 POINT and a
 * SPATIAL INDEX for discovery.
 */

const GENDERS = ['female', 'male', 'non_binary', 'prefer_not_to_say'];
const VERIFICATION = ['unsubmitted', 'pending', 'approved', 'rejected', 'expired'];

function address(t) {
  t.string('address_line1', 120).nullable();
  t.string('address_line2', 120).nullable();
  t.string('city', 80).nullable();
  t.string('state', 80).nullable();
  t.string('postal_code', 12).nullable();
  t.specificType('country', 'CHAR(2)').notNullable().defaultTo('IN');
}

function profileChild(knex, name) {
  return knex.schema.createTable(name, (t) => {
    innodb(t);
    t.bigInteger('provider_profile_id').unsigned().notNullable();
    t.string('code', 32).notNullable();
    t.primary(['provider_profile_id', 'code']);
    t.index(['code', 'provider_profile_id'], `${name}_code_idx`);
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('CASCADE');
  });
}

export async function up(knex) {
  await knex.schema.createTable('seeker_profiles', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'user_id').unique('seeker_profiles_user_unique');
    t.date('date_of_birth').nullable();
    t.enu('gender', GENDERS).nullable();
    t.string('occupation', 80).nullable();
    address(t);
    t.decimal('latitude', 9, 6).nullable();
    t.decimal('longitude', 9, 6).nullable();
    t.enu('care_level', ['light', 'moderate', 'high', 'intensive']).nullable();
    t.text('current_situation').nullable();
    t.text('needs_description').nullable();
    t.json('assistance_types').nullable();
    t.json('support_requirements').nullable();
    t.string('emergency_contact_name', 80).nullable();
    t.string('emergency_contact_relation', 40).nullable();
    t.string('emergency_contact_phone', 16).nullable();
    t.string('photo_key', 255).nullable();
    t.enu('verification_status', VERIFICATION).notNullable().defaultTo('unsubmitted');
    datetime3(t, 'completed_at').nullable();
    timestamps(knex, t);
  });

  await knex.schema.createTable('provider_profiles', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'user_id').unique('provider_profiles_user_unique');
    t.date('date_of_birth').nullable();
    t.enu('gender', GENDERS).nullable();
    t.string('headline', 120).nullable();
    t.text('bio').nullable();
    t.text('professional_background').nullable();
    t.tinyint('experience_years').unsigned().nullable();
    t.json('work_history').nullable();
    t.json('qualifications').nullable();
    t.json('certifications').nullable();
    t.integer('hourly_rate').unsigned().nullable();
    t.specificType('currency', 'CHAR(3)').notNullable().defaultTo('INR');
    t.boolean('is_available').notNullable().defaultTo(true);
    address(t);
    t.smallint('max_travel_km').unsigned().notNullable().defaultTo(10);
    t.string('photo_key', 255).nullable();
    t.enu('verification_status', VERIFICATION).notNullable().defaultTo('unsubmitted');
    datetime3(t, 'verification_expires_at').nullable();
    t.integer('rating_sum').unsigned().notNullable().defaultTo(0);
    t.integer('rating_count').unsigned().notNullable().defaultTo(0);
    datetime3(t, 'completed_at').nullable();
    timestamps(knex, t);
    t.index(['verification_status', 'is_available', 'hourly_rate'], 'provider_profiles_search_idx');
    t.index(['verification_status', 'experience_years'], 'provider_profiles_experience_idx');
  });
  await knex.raw(
    'ALTER TABLE provider_profiles ADD CONSTRAINT provider_profiles_travel_chk CHECK (max_travel_km BETWEEN 1 AND 200)',
  );

  await knex.schema.createTable('provider_locations', (t) => {
    innodb(t);
    t.bigInteger('provider_profile_id').unsigned().notNullable().primary();
    t.specificType('location', 'POINT SRID 4326').notNullable();
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('CASCADE');
  });
  await knex.raw(
    'ALTER TABLE provider_locations ADD SPATIAL INDEX provider_locations_location_sidx (location)',
  );

  await profileChild(knex, 'provider_specializations');
  await profileChild(knex, 'provider_service_types');
  await profileChild(knex, 'provider_languages');

  await knex.schema.createTable('provider_availability_slots', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.bigInteger('provider_profile_id').unsigned().notNullable();
    t.tinyint('day_of_week').unsigned().notNullable();
    t.time('start_time').notNullable();
    t.time('end_time').notNullable();
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('CASCADE');
    t.index(['day_of_week', 'provider_profile_id'], 'provider_slots_day_idx');
  });
  await knex.raw(
    'ALTER TABLE provider_availability_slots ADD CONSTRAINT provider_slots_day_chk CHECK (day_of_week BETWEEN 0 AND 6), ADD CONSTRAINT provider_slots_time_chk CHECK (end_time > start_time)',
  );
}

export async function down(knex) {
  for (const table of [
    'provider_availability_slots',
    'provider_languages',
    'provider_service_types',
    'provider_specializations',
    'provider_locations',
    'provider_profiles',
    'seeker_profiles',
  ]) {
    await knex.schema.dropTable(table);
  }
}
