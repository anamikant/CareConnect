import { purgeExpiredJob } from './jobs/purgeExpired.js';
import { createAdminsModule } from './modules/admins/index.js';
import { createAuditModule } from './modules/audit/index.js';
import { createAuthModule } from './modules/auth/index.js';
import { createUsersModule } from './modules/users/index.js';

/**
 * Composition root: builds every module from the app deps in dependency order (plan §5.3),
 * registers event listeners and scheduled jobs, and mounts the routers on `/api/v1`.
 * Modules receive the services they may call as explicit dependencies.
 *
 * @param {object} deps `{ env, db, logger, eventBus, scheduler, mailer, storage, cache, pubsub,
 *   face, geocoder }`
 */
export function createContainer(deps) {
  const users = createUsersModule(deps);
  const audit = createAuditModule(deps);
  const auth = createAuthModule({ ...deps, users: users.service });
  const admins = createAdminsModule({
    ...deps,
    users: users.service,
    audit: audit.service,
    otp: auth.otp,
  });
  auth.setPermissionLoader((userId) => admins.service.getPermissions(userId));
  auth.service.registerCompleteHandler('admin_invite', (input) =>
    admins.service.completeInvite(input),
  );
  const { guards } = auth;

  const modules = { users, audit, auth, admins };
  const routers = [auth.createRouter(), users.createRouter(guards), admins.createRouter(guards)];

  const purgeSteps = [...auth.purgeSteps];
  if (deps.scheduler && !deps.scheduler.jobNames().includes('purgeExpired')) {
    deps.scheduler.register(purgeExpiredJob(purgeSteps));
  }

  return {
    modules,
    guards,
    mount(router) {
      for (const moduleRouter of routers) router.use(moduleRouter);
    },
  };
}
