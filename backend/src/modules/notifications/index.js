import { createNotificationsRouter } from './notifications.routes.js';
import { createNotificationsService } from './notifications.service.js';

/** Public API of the notifications module (it only listens to events; nobody imports it). */
export function createNotificationsModule(deps) {
  const service = createNotificationsService(deps);
  return {
    service,
    createRouter: (guards) => createNotificationsRouter({ service, guards }),
    purgeSteps: [{ name: 'notifications', run: (limit) => service.purge(limit) }],
  };
}
