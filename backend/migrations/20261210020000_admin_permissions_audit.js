import { datetime3, innodb, userFk } from '../src/db/migrationHelpers.js';

/** `admin_permissions` (plan §6.1) and the append-only `audit_logs` (plan §6.13). */
export async function up(knex) {
  await knex.schema.createTable('admin_permissions', (t) => {
    innodb(t);
    userFk(t, 'user_id');
    t.string('permission', 48).notNullable();
    datetime3(t, 'created_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP(3)'));
    t.primary(['user_id', 'permission']);
  });

  await knex.schema.createTable('audit_logs', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'actor_id', { nullable: true });
    t.string('actor_role', 16).nullable();
    t.string('action', 64).notNullable();
    t.string('target_type', 32).nullable();
    t.bigInteger('target_id').unsigned().nullable();
    t.string('ip', 45).nullable();
    t.string('user_agent', 255).nullable();
    t.json('meta').nullable();
    datetime3(t, 'created_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP(3)'));
    t.index(['target_type', 'target_id', 'created_at'], 'audit_logs_target_idx');
    t.index(['actor_id', 'created_at'], 'audit_logs_actor_idx');
    t.index(['created_at'], 'audit_logs_created_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('audit_logs');
  await knex.schema.dropTable('admin_permissions');
}
