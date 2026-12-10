import { datetime3, innodb, timestamps } from '../src/db/migrationHelpers.js';

/** `users` (plan §6.1). */
export async function up(knex) {
  await knex.schema.createTable('users', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.string('email', 254).notNullable().unique('users_email_unique');
    t.string('name', 80).notNullable();
    t.string('phone', 16).nullable().unique('users_phone_unique');
    t.specificType('password_hash', 'CHAR(60)').notNullable();
    t.enu('role', ['seeker', 'provider', 'admin']).notNullable();
    t.enu('status', ['active', 'suspended', 'deleted']).notNullable().defaultTo('active');
    datetime3(t, 'email_verified_at').nullable();
    t.integer('token_version').unsigned().notNullable().defaultTo(0);
    datetime3(t, 'last_login_at').nullable();
    datetime3(t, 'deleted_at').nullable();
    timestamps(knex, t);
    t.index(['role', 'status', 'created_at'], 'users_role_status_created_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('users');
}
