import { createApp } from '../../src/app.js';
import { createEventBus } from '../../src/events/eventBus.js';
import { createLogger } from '../../src/infra/logger.js';
import { createAppDb, testEnv } from './db.js';

export const ALLOWED_ORIGIN = 'http://localhost:5173';

/**
 * Builds an app wired to the test database. Call `close()` in `afterAll`.
 * @param {object} [options]
 * @param {(router: import('express').Router, deps: object) => void} [options.mountRoutes]
 * @param {import('knex').Knex} [options.db] Use another Knex instance (e.g. one that cannot connect).
 */
export function buildTestApp({ mountRoutes, db, envOverrides } = {}) {
  const env = testEnv(envOverrides);
  const logger = createLogger({ level: 'silent' });
  const database = db ?? createAppDb(env);
  const eventBus = createEventBus({ logger });
  const app = createApp({ env, db: database, logger, eventBus, mountRoutes });
  return { app, env, db: database, logger, eventBus, close: () => database.destroy() };
}
