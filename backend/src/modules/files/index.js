import { createFilesRouter } from './files.routes.js';
import { createFilesService } from './files.service.js';

/** Public API of the files module. Profile modules register where a role's photo key goes. */
export function createFilesModule(deps) {
  const service = createFilesService(deps);
  const photoTargets = new Map();
  return {
    service,
    registerPhotoTarget(role, setPhoto) {
      photoTargets.set(role, setPhoto);
    },
    createRouter: (guards) => createFilesRouter({ service, guards, photoTargets }),
  };
}
