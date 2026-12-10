import { datetime3, innodb, timestamps, userFk } from '../src/db/migrationHelpers.js';

/**
 * Identity verifications (plan §6.6). One pending submission per user is enforced by the UNIQUE
 * generated column `pending_user_key`. File keys are cleared once the retention job deletes the
 * files; the decision record stays.
 */

const DOCUMENT_TYPES = ['aadhaar_masked', 'pan', 'passport', 'driving_licence', 'voter_id'];

export async function up(knex) {
  await knex.schema.createTable('verifications', (t) => {
    innodb(t);
    t.bigIncrements('id').unsigned().primary();
    userFk(t, 'user_id');
    t.enu('role', ['seeker', 'provider']).notNullable();
    t.enu('status', ['pending', 'approved', 'rejected']).notNullable().defaultTo('pending');
    t.enu('document_type', DOCUMENT_TYPES).notNullable();
    t.string('masked_aadhaar', 14).nullable();
    t.string('document_key', 255).nullable();
    t.string('live_photo_key', 255).nullable();
    t.string('consent_version', 16).notNullable();
    datetime3(t, 'consent_accepted_at').notNullable();
    t.string('consent_ip', 45).nullable();
    t.string('face_match_provider', 32).nullable();
    t.decimal('face_match_similarity', 5, 2).nullable();
    datetime3(t, 'face_match_checked_at').nullable();
    t.string('face_match_error', 255).nullable();
    userFk(t, 'reviewed_by', { nullable: true });
    datetime3(t, 'reviewed_at').nullable();
    t.string('decision_reason', 500).nullable();
    datetime3(t, 'files_purge_after').nullable();
    datetime3(t, 'files_purged_at').nullable();
    timestamps(knex, t);
    t.index(['status', 'created_at'], 'verifications_status_created_idx');
    t.index(['user_id', 'created_at'], 'verifications_user_created_idx');
    t.index(['files_purge_after'], 'verifications_purge_idx');
  });
  await knex.raw(
    "ALTER TABLE verifications ADD COLUMN pending_user_key BIGINT UNSIGNED AS (IF(status = 'pending', user_id, NULL)) STORED, ADD UNIQUE INDEX verifications_one_pending (pending_user_key)",
  );
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('verifications');
}
