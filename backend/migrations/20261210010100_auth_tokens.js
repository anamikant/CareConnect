import { datetime3, innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/** `otp_codes` and `refresh_tokens` (plan §6.2, §6.3). */
export async function up(knex) {
  await knex.schema.createTable('otp_codes', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    t.string('email', 254).notNullable();
    t.enu('purpose', ['register', 'reset_password', 'admin_invite']).notNullable();
    t.specificType('code_hash', 'CHAR(64)').notNullable();
    t.tinyint('attempts').unsigned().notNullable().defaultTo(0);
    t.tinyint('send_count').unsigned().notNullable().defaultTo(0);
    datetime3(t, 'last_sent_at').notNullable();
    datetime3(t, 'expires_at').notNullable();
    datetime3(t, 'consumed_at').nullable();
    timestamps(knex, t);
    t.unique(['email', 'purpose'], 'otp_codes_email_purpose_unique');
    t.index(['expires_at'], 'otp_codes_expires_idx');
  });

  await knex.schema.createTable('refresh_tokens', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'user_id');
    t.specificType('token_hash', 'CHAR(64)').notNullable().unique('refresh_tokens_hash_unique');
    t.specificType('family_id', 'CHAR(36)').notNullable();
    datetime3(t, 'expires_at').notNullable();
    datetime3(t, 'revoked_at').nullable();
    t.specificType('replaced_by_hash', 'CHAR(64)').nullable();
    t.string('user_agent', 255).nullable();
    t.string('ip', 45).nullable();
    timestamps(knex, t);
    t.index(['family_id'], 'refresh_tokens_family_idx');
    t.index(['expires_at'], 'refresh_tokens_expires_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('refresh_tokens');
  await knex.schema.dropTable('otp_codes');
}
