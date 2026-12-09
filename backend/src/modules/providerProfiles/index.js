import { createProviderProfilesRouter } from './providerProfiles.routes.js';
import { createProviderProfilesService } from './providerProfiles.service.js';

export { ratingOf, toProviderPublic } from './providerProfiles.serializer.js';

/**
 * Public API of the providerProfiles module.
 * @param {object} deps App deps plus `files`, `geo` and `users` (services).
 */
export function createProviderProfilesModule(deps) {
  const service = createProviderProfilesService(deps);
  return { service, createRouter: (guards) => createProviderProfilesRouter({ service, guards }) };
}
