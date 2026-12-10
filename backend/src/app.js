import cookieParser from 'cookie-parser';
import express from 'express';
import { API_PREFIX, JSON_BODY_LIMIT } from './config/constants.js';
import {
  corsAllowlist,
  errorHandler,
  httpLogger,
  notFound,
  originCheck,
  requestId,
  securityHeaders,
} from './core/middleware/index.js';
import { apiRouter, mountApiRoutes } from './routes/api.js';
import { signedFilesRouter } from './routes/files.js';
import { healthRouter } from './routes/health.js';

/**
 * Builds the Express app without listening, so tests can drive it with supertest.
 *
 * @param {object} deps
 * @param {ReturnType<typeof import('./config/env.js').loadEnv>} deps.env
 * @param {import('knex').Knex} deps.db
 * @param {import('pino').Logger} deps.logger
 * @param {ReturnType<typeof import('./events/eventBus.js').createEventBus>} [deps.eventBus]
 * @param {object} [deps.mailer] Infrastructure adapters from `infra/index.js` (`mailer`, `storage`,
 *   `cache`, `pubsub`, `face`, `geocoder`) are passed as top-level deps.
 * @param {(router: import('express').Router, deps: object) => void} [deps.mountRoutes]
 *   Registers the `/api/v1` routers; tests pass their own.
 */
export function createApp(deps) {
  const { env, logger, mountRoutes = mountApiRoutes } = deps;
  const app = express();

  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  // Behind a load balancer or nginx, req.ip and req.protocol come from X-Forwarded-* (TRUST_PROXY).
  app.set('trust proxy', env.trustProxy ?? false);
  app.locals.deps = deps;

  app.use(requestId());
  app.use(httpLogger(logger));
  app.use(securityHeaders());
  app.use(corsAllowlist(env.corsOrigins));
  app.use(originCheck(env.corsOrigins));
  app.use(express.json({ limit: JSON_BODY_LIMIT, strict: true }));
  app.use(cookieParser());

  app.use(healthRouter(deps));
  if (deps.storage?.driver === 'local') app.use(API_PREFIX, signedFilesRouter(deps));
  app.use(API_PREFIX, apiRouter(deps, mountRoutes));

  app.use(notFound());
  app.use(errorHandler(logger, { isProduction: env.isProduction }));
  return app;
}
