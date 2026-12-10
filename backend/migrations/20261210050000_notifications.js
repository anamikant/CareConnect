import { datetime3, innodb, userFk } from '../src/db/migrationHelpers.js';

/** In-app notifications (plan §6.11): saved first, then pushed over SSE. */
export async function up(knex) {
  await knex.schema.createTable('notifications', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'user_id');
    t.string('type', 48).notNullable();
    t.string('title', 120).notNullable();
    t.string('body', 500).notNullable();
    t.json('data').nullable();
    datetime3(t, 'read_at').nullable();
    datetime3(t, 'created_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP(3)'));
    t.index(['user_id', 'id'], 'notifications_user_id_idx');
    t.index(['user_id', 'read_at'], 'notifications_user_read_idx');
    t.index(['created_at'], 'notifications_created_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('notifications');
}
