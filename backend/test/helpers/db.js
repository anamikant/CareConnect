import { loadEnv } from '../../src/config/env.js';
import { createDb } from '../../src/db/knex.js';

/** Validated test configuration (NODE_ENV=test, so `db.database` is careconnect_test). */
export function testEnv(overrides = {}) {
  return loadEnv({ ...process.env, ...overrides });
}

/** Knex as the DML-only app user, exactly like the API. */
export function createAppDb(env = testEnv(), overrides = {}) {
  return createDb(env.db, { poolMax: 5, ...overrides });
}

/** Knex as the migration user (DDL rights), for migrations, truncation and temporary tables. */
export function createAdminDb(env = testEnv(), overrides = {}) {
  return createDb(env.db, {
    user: env.db.migrationUser,
    password: env.db.migrationPassword,
    poolMax: 1,
    ...overrides,
  });
}

/** Empties every application table (not the Knex bookkeeping tables) on one connection. */
export async function truncateAll() {
  const admin = createAdminDb();
  try {
    const [tables] = await admin.raw(
      `SELECT TABLE_NAME AS name FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
         AND TABLE_NAME NOT LIKE 'knex\\_migrations%'`,
    );
    if (!tables.length) return;
    await admin.raw('SET FOREIGN_KEY_CHECKS = 0');
    for (const { name } of tables) await admin.raw('TRUNCATE TABLE ??', [name]);
    await admin.raw('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    await admin.destroy();
  }
}
