import { innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/** Reviews (plan §6.10): one per completed booking, linked to it (fixes D3). */
export async function up(knex) {
  await knex.schema.createTable('reviews', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.bigInteger('booking_id').unsigned().notNullable().unique('reviews_booking_unique');
    t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
    userFk(t, 'seeker_id');
    userFk(t, 'provider_id');
    t.bigInteger('provider_profile_id').unsigned().notNullable();
    t.foreign('provider_profile_id').references('provider_profiles.id').onDelete('RESTRICT');
    t.tinyint('rating').unsigned().notNullable();
    t.string('comment', 1000).nullable();
    t.enu('status', ['visible', 'hidden']).notNullable().defaultTo('visible');
    userFk(t, 'moderated_by', { nullable: true });
    t.string('moderation_reason', 500).nullable();
    timestamps(knex, t);
    t.index(['provider_profile_id', 'status', 'created_at'], 'reviews_provider_idx');
    t.index(['seeker_id', 'created_at'], 'reviews_seeker_idx');
    t.index(['status', 'created_at'], 'reviews_status_idx');
  });
  await knex.raw(
    'ALTER TABLE reviews ADD CONSTRAINT reviews_rating_check CHECK (rating BETWEEN 1 AND 5)',
  );
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('reviews');
}
