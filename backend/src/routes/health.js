import { Router } from 'express';
import { READINESS_TIMEOUT_MS } from '../config/constants.js';
import { ServiceUnavailableError } from '../core/errors/index.js';
import { ok } from '../core/http/index.js';
import { pingDb } from '../db/knex.js';

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('readiness check timed out')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * `/healthz`: the process is up (liveness, never touches dependencies).
 * `/readyz`: the API can serve traffic, i.e. MySQL answers `SELECT 1` (readiness).
 */
export function healthRouter({ db, logger }) {
  const router = Router();

  router.get('/healthz', (_req, res) => ok(res, { status: 'ok' }));

  router.get('/readyz', async (req, res) => {
    try {
      await withTimeout(pingDb(db), READINESS_TIMEOUT_MS);
    } catch (err) {
      (req.log ?? logger).warn({ errCode: err.code ?? err.message }, 'readiness check failed');
      throw new ServiceUnavailableError('Not ready', { code: 'NOT_READY' });
    }
    return ok(res, { status: 'ready', checks: { database: 'ok' } });
  });

  return router;
}
