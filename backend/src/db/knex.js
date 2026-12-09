import knex from 'knex';
import { buildConnection, setUtcSession } from './connection.js';

/**
 * Creates the API's Knex instance (the DML-only app user).
 * @param {object} dbConfig `env.db` from `loadEnv()`.
 * @param {object} [overrides]
 * @param {string} [overrides.user] Connect as another user (tests use the migration user).
 * @param {string} [overrides.password]
 * @param {number} [overrides.poolMax]
 * @param {number} [overrides.acquireTimeoutMs] How long a query waits for a connection.
 */
export function createDb(dbConfig, overrides = {}) {
  return knex({
    client: 'mysql2',
    connection: buildConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: overrides.user ?? dbConfig.user,
      password: overrides.password ?? dbConfig.password,
      database: dbConfig.database,
      ssl: dbConfig.ssl,
    }),
    pool: {
      min: 0,
      max: overrides.poolMax ?? dbConfig.poolMax,
      afterCreate: setUtcSession,
    },
    acquireConnectionTimeout: overrides.acquireTimeoutMs ?? 10_000,
  });
}

/** Runs `SELECT 1`; resolves when the database answers. Used by `/readyz`. */
export async function pingDb(db) {
  await db.raw('SELECT 1');
}
