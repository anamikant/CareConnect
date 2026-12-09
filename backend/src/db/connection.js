/**
 * mysql2 connection settings shared by the API pool (`db/knex.js`) and the Knex CLI
 * (`knexfile.js`), so both follow the same rules. This file imports nothing from the app.
 */

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export function isLoopbackHost(host) {
  return LOOPBACK_HOSTS.has(host);
}

/**
 * @param {object} options
 * @param {string} options.host
 * @param {number} options.port
 * @param {string} options.user
 * @param {string} options.password
 * @param {string} options.database
 * @param {boolean} options.ssl
 */
export function buildConnection({ host, port, user, password, database, ssl }) {
  return {
    host,
    port,
    user,
    password,
    database,
    charset: 'utf8mb4',
    // mysql2 reads and writes DATETIME values as UTC; the session time zone matches (plan A1).
    timezone: 'Z',
    dateStrings: false,
    supportBigNumbers: true,
    bigNumberStrings: false,
    ssl: ssl ? { rejectUnauthorized: true } : undefined,
    // MySQL 8.4 authenticates with caching_sha2_password, which needs the server's RSA key on a
    // non-TLS first login. Fetching that key is safe only over loopback (no network path to
    // spoof it); any remote database must use DB_SSL=true.
    allowPublicKeyRetrieval: !ssl && isLoopbackHost(host),
  };
}

/** Pool hook: every new connection works in UTC (plan A1). */
export function setUtcSession(conn, done) {
  conn.query("SET time_zone = '+00:00'", (err) => done(err, conn));
}
