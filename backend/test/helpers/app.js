import { createApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';
import { createEventBus } from '../../src/events/eventBus.js';
import { createLocalInfra } from '../../src/infra/index.js';
import { createLogger } from '../../src/infra/logger.js';
import { createScheduler } from '../../src/jobs/scheduler.js';
import { createAppDb, testEnv } from './db.js';

export const ALLOWED_ORIGIN = 'http://localhost:5173';

/**
 * Builds an app wired to the test database and in-process adapters (console mail, local storage,
 * memory cache and pub/sub). Call `close()` in `afterAll`.
 * @param {object} [options]
 * @param {(router: import('express').Router, deps: object) => void} [options.mountRoutes]
 * @param {import('knex').Knex} [options.db] Use another Knex instance (e.g. one that cannot connect).
 * @param {object} [options.envOverrides] Raw environment variables to override.
 * @param {object} [options.infra] Adapters to swap in (e.g. `{ face: fakeMatcher }`).
 */
export function buildTestApp({ mountRoutes, db, envOverrides, infra: infraOverrides } = {}) {
  const env = testEnv(envOverrides);
  const logger = createLogger({ level: 'silent' });
  const database = db ?? createAppDb(env);
  const eventBus = createEventBus({ logger });
  const infra = createLocalInfra(env, { logger, overrides: infraOverrides });
  const scheduler = createScheduler({ db: database, logger, lockPrefix: 'cc:test:' });
  const { close: _close, ...adapters } = infra;
  const deps = { env, db: database, logger, eventBus, scheduler, ...adapters };
  // Tests that pass their own routes get no modules (and no jobs).
  const container = mountRoutes ? null : createContainer(deps);
  const app = createApp({ ...deps, container, mountRoutes });
  return {
    app,
    ...deps,
    infra,
    container,
    modules: container?.modules,
    close: async () => {
      await scheduler.stop();
      await infra.close();
      await database.destroy();
    },
  };
}
