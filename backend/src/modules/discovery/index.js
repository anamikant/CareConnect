import { createDiscoveryRouter } from './discovery.routes.js';
import { createDiscoveryService } from './discovery.service.js';

/**
 * Public API of the discovery module.
 * @param {object} deps App deps plus `files` and `providerProfiles` (services).
 */
export function createDiscoveryModule(deps) {
  const service = createDiscoveryService(deps);
  return {
    service,
    createRouter: (guards) => createDiscoveryRouter({ service, guards }),
  };
}
