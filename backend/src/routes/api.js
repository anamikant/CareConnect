import { Router } from 'express';

/**
 * Mounts every module router under `/api/v1`. Modules are added here as their tasks land
 * (auth in T1.1, and so on); each module exports its router from its `index.js`.
 */
export function mountApiRoutes(_router, _deps) {}

export function apiRouter(deps, mount = mountApiRoutes) {
  const router = Router();
  mount(router, deps);
  return router;
}
