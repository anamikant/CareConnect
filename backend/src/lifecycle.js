/**
 * Graceful shutdown in dependency order: stop the jobs (waiting for runs in progress), stop
 * accepting HTTP connections and let open requests finish, destroy the Knex pool, then close the
 * infrastructure adapters (Redis connections, mail transports).
 * Calling the returned function more than once runs the sequence only once.
 *
 * @param {object} deps
 * @param {{ stop: () => Promise<void> }} deps.scheduler
 * @param {import('node:http').Server} deps.server
 * @param {import('knex').Knex} deps.db
 * @param {import('pino').Logger} deps.logger
 * @param {{ close: () => Promise<void> }} [deps.infra]
 * @returns {(signal: string) => Promise<void>}
 */
export function createShutdown({ scheduler, server, db, logger, infra }) {
  let pending = null;

  async function run(signal) {
    logger.info({ signal }, 'shutting down');
    await scheduler.stop();
    await new Promise((resolve, reject) => {
      server.close((err) =>
        err && err.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(err) : resolve(),
      );
      server.closeIdleConnections?.();
    });
    await db.destroy();
    await infra?.close();
    logger.info('shutdown complete');
  }

  return function shutdown(signal) {
    pending ??= run(signal);
    return pending;
  };
}
