import { createGeoRouter } from './geo.routes.js';
import { createGeoService } from './geo.service.js';

export { addressLine } from './geo.service.js';

export function createGeoModule(deps) {
  const service = createGeoService(deps);
  return { service, createRouter: (guards) => createGeoRouter({ service, guards }) };
}
