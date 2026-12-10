import 'dotenv/config';
import { createApp } from './app.js';
import { SHUTDOWN_TIMEOUT_MS } from './config/constants.js';
import { loadEnv } from './config/env.js';
import { createDb } from './db/knex.js';
import { createEventBus } from './events/eventBus.js';
import { createInfra } from './infra/index.js';
import { createLogger } from './infra/logger.js';
import { createScheduler } from './jobs/scheduler.js';
import { createShutdown } from './lifecycle.js';

/** Bootstrap: env → logger → db → adapters → app → jobs → listen, with graceful shutdown on SIGTERM/SIGINT. */

let env;
try {
  env = loadEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const logger = createLogger({ level: env.logLevel, pretty: env.nodeEnv === 'development' });
const db = createDb(env.db);
const infra = await createInfra(env, { logger });
const eventBus = createEventBus({ logger });
const scheduler = createScheduler({ db, logger });
// Jobs are registered here as their modules land (purgeExpired in T1.1, and so on).

const app = createApp({ env, db, logger, eventBus, scheduler, ...infra });
const server = app.listen(env.port, () => {
  logger.info({ port: env.port, env: env.nodeEnv }, 'CareConnect API listening');
  scheduler.start();
});

const shutdown = createShutdown({ scheduler, server, db, logger, infra });

function onSignal(signal) {
  const force = setTimeout(() => {
    logger.error('shutdown timed out, exiting');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  force.unref();
  shutdown(signal).then(
    () => process.exit(0),
    (err) => {
      logger.error({ err }, 'shutdown failed');
      process.exit(1);
    },
  );
}

process.on('SIGTERM', () => onSignal('SIGTERM'));
process.on('SIGINT', () => onSignal('SIGINT'));
process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled rejection'));
