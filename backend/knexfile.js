import 'dotenv/config';

/**
 * Knex configuration used by the CLI (`npm run db:migrate`, `db:rollback`, `db:seed`).
 * Migrations run as the separate migration user (DDL rights); the API itself connects as
 * the DML-only app user (plan §8.4). The `test` environment targets careconnect_test.
 */

const env = process.env;
const host = env.DB_HOST ?? '127.0.0.1';
const useTls = env.DB_SSL === 'true';
const isLoopback = ['127.0.0.1', 'localhost', '::1'].includes(host);

const connection = (database) => ({
  host,
  port: Number(env.DB_PORT ?? 3306),
  user: env.DB_MIGRATION_USER ?? env.DB_USER,
  password: env.DB_MIGRATION_PASSWORD ?? env.DB_PASSWORD,
  database,
  charset: 'utf8mb4',
  timezone: 'Z',
  supportBigNumbers: true,
  bigNumberStrings: false,
  ssl: useTls ? { rejectUnauthorized: true } : undefined,
  // MySQL 8.4 authenticates with caching_sha2_password, which needs the server's RSA key on a
  // non-TLS first login. Fetching that key is safe only over loopback (no network path to spoof);
  // any remote database must use DB_SSL=true.
  allowPublicKeyRetrieval: !useTls && isLoopback,
});

const base = (database) => ({
  client: 'mysql2',
  connection: connection(database),
  pool: {
    min: 0,
    max: 2,
    // Every session works in UTC (plan A1).
    afterCreate: (conn, done) => conn.query("SET time_zone = '+00:00'", (err) => done(err, conn)),
  },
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
  development: base(env.DB_NAME ?? 'careconnect'),
  test: base(env.DB_TEST_NAME ?? 'careconnect_test'),
  production: base(env.DB_NAME),
};
