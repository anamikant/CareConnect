import { createUsersRouter } from './users.routes.js';
import { createUsersService } from './users.service.js';

export { firstName, toAdmin, toPublicName, toSelf } from './users.serializer.js';

/** Public API of the users module. */
export function createUsersModule(deps) {
  const service = createUsersService(deps);
  return {
    service,
    createRouter: (guards) => createUsersRouter({ service, guards }),
  };
}
