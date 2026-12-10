import { createSeekerProfilesRouter } from './seekerProfiles.routes.js';
import { createSeekerProfilesService } from './seekerProfiles.service.js';

/**
 * Public API of the seekerProfiles module.
 * @param {object} deps App deps plus `files` and `geo` (services).
 */
export function createSeekerProfilesModule(deps) {
  const service = createSeekerProfilesService(deps);
  return { service, createRouter: (guards) => createSeekerProfilesRouter({ service, guards }) };
}
