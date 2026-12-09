import { Router } from 'express';
import { createContainer } from '../container.js';

/**
 * Mounts every module router under `/api/v1`. The container (`src/container.js`) builds the
 * modules; pass `deps.container` to reuse one that was built already (server and tests do).
 */
export function mountApiRoutes(router, deps) {
  const container = deps.container ?? createContainer(deps);
  container.mount(router);
}

export function apiRouter(deps, mount = mountApiRoutes) {
  const router = Router();
  mount(router, deps);
  return router;
}
