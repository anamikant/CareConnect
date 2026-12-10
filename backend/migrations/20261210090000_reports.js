import { innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

const REASONS = [
  'harassment',
  'safety_concern',
  'no_show',
  'fraud',
  'inappropriate_content',
  'other',
];

/** Reports (plan §6.12): members report other members, optionally about a shared booking. */
export async function up(knex) {
  await knex.schema.createTable('reports', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'reporter_id');
    userFk(t, 'target_user_id');
    t.bigInteger('booking_id').unsigned().nullable();
    t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
    t.enu('reason', REASONS).notNullable();
    t.text('details').notNullable();
    t.enu('status', ['open', 'reviewing', 'resolved', 'dismissed']).notNullable().defaultTo('open');
    userFk(t, 'handled_by', { nullable: true });
    t.string('resolution_note', 500).nullable();
    timestamps(knex, t);
    t.index(['status', 'created_at'], 'reports_status_created_idx');
    t.index(['reporter_id', 'target_user_id', 'status'], 'reports_reporter_target_idx');
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('reports');
}
