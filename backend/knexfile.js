import 'dotenv/config';
import { buildConnection, setUtcSession } from './src/db/connection.js';

/**
 * Knex configuration used by the CLI (`npm run db:migrate`, `db:rollback`, `db:seed`).
 * Migrations run as the separate migration user (DDL rights); the API itself connects as
 * the DML-only app user (plan §8.4). The `test` environment targets careconnect_test.
 * Connection rules (UTC, TLS, key retrieval) live in src/db/connection.js, shared with the API.
 */

const env = process.env;

const connection = (database) =>
  buildConnection({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_MIGRATION_USER || env.DB_USER,
    password: env.DB_MIGRATION_PASSWORD || env.DB_PASSWORD,
    database,
    ssl: env.DB_SSL === 'true',
  });

const base = (database) => ({
  client: 'mysql2',
  connection: connection(database),
  pool: { min: 0, max: 2, afterCreate: setUtcSession },
  migrations: {
    directory: './migrations',
    tableName: 'knex_migrations',
    loadExtensions: ['.js'],
  },
  seeds: {
    directory: './seeds',
    loadExtensions: ['.js'],
  },
});

export default {
  development: base(env.DB_NAME || 'careconnect'),
  test: base(env.DB_TEST_NAME || 'careconnect_test'),
  production: base(env.DB_NAME),
};
