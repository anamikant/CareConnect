import { purgeExpiredJob } from './jobs/purgeExpired.js';
import { createAdminDashboardModule } from './modules/adminDashboard/index.js';
import { createAdminsModule } from './modules/admins/index.js';
import { createAdminUsersModule } from './modules/adminUsers/index.js';
import { createAuditModule } from './modules/audit/index.js';
import { createAuthModule } from './modules/auth/index.js';
import { createBookingsModule } from './modules/bookings/index.js';
import { createCareRequestsModule } from './modules/careRequests/index.js';
import { createDiscoveryModule } from './modules/discovery/index.js';
import { createFilesModule } from './modules/files/index.js';
import { createGeoModule } from './modules/geo/index.js';
import { createNotificationsModule } from './modules/notifications/index.js';
import { createProviderProfilesModule } from './modules/providerProfiles/index.js';
import { createReportsModule } from './modules/reports/index.js';
import { createReviewsModule } from './modules/reviews/index.js';
import { createSeekerProfilesModule } from './modules/seekerProfiles/index.js';
import { createUsersModule } from './modules/users/index.js';
import { createVerificationModule } from './modules/verification/index.js';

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

  const files = createFilesModule(deps);
  const geo = createGeoModule(deps);
  const profileDeps = { ...deps, users: users.service, files: files.service, geo: geo.service };
  const seekerProfiles = createSeekerProfilesModule(profileDeps);
  const providerProfiles = createProviderProfilesModule(profileDeps);
  files.registerPhotoTarget('seeker', (userId, key) =>
    seekerProfiles.service.setPhoto(userId, key),
  );
  files.registerPhotoTarget('provider', (userId, key) =>
    providerProfiles.service.setPhoto(userId, key),
  );

  const verification = createVerificationModule({
    ...deps,
    users: users.service,
    files: files.service,
    audit: audit.service,
    seekerProfiles: seekerProfiles.service,
    providerProfiles: providerProfiles.service,
  });

  const discovery = createDiscoveryModule({
    ...deps,
    files: files.service,
    providerProfiles: providerProfiles.service,
  });

  const bookings = createBookingsModule({ ...deps, users: users.service });
  const careRequests = createCareRequestsModule({
    ...deps,
    users: users.service,
    seekerProfiles: seekerProfiles.service,
    providerProfiles: providerProfiles.service,
    bookings: bookings.service,
  });

  const reviews = createReviewsModule({
    ...deps,
    bookings: bookings.service,
    providerProfiles: providerProfiles.service,
    audit: audit.service,
  });

  const reports = createReportsModule({
    ...deps,
    users: users.service,
    bookings: bookings.service,
    audit: audit.service,
  });
  const adminUsers = createAdminUsersModule({
    ...deps,
    users: users.service,
    tokens: auth.tokens,
    seekerProfiles: seekerProfiles.service,
    providerProfiles: providerProfiles.service,
    files: files.service,
    audit: audit.service,
  });
  // Read-only counts over every module's tables; nothing depends on it.
  const adminDashboard = createAdminDashboardModule(deps);

  // Listens to domain events only; nothing depends on it.
  const notifications = createNotificationsModule(deps);

  const modules = {
    users,
    audit,
    auth,
    admins,
    files,
    geo,
    seekerProfiles,
    providerProfiles,
    verification,
    discovery,
    bookings,
    careRequests,
    reviews,
    reports,
    adminUsers,
    adminDashboard,
    notifications,
  };
  const routers = [
    auth.createRouter(),
    users.createRouter(guards),
    admins.createRouter(guards),
    adminUsers.createRouter(guards),
    adminDashboard.createRouter(guards),
    audit.createRouter(guards),
    files.createRouter(guards),
    geo.createRouter(guards),
    seekerProfiles.createRouter(guards),
    providerProfiles.createRouter(guards),
    verification.createRouter(guards),
    discovery.createRouter(guards),
    bookings.createRouter(guards),
    careRequests.createRouter(guards),
    reviews.createRouter(guards),
    reports.createRouter(guards),
    notifications.createRouter(guards),
  ];

  const purgeSteps = [
    ...auth.purgeSteps,
    ...notifications.purgeSteps,
    ...bookings.purgeSteps,
    ...careRequests.purgeSteps,
  ];
  const jobs = [purgeExpiredJob(purgeSteps), verification.retentionJob, careRequests.expireJob];
  for (const job of jobs) {
    if (deps.scheduler && !deps.scheduler.jobNames().includes(job.name))
      deps.scheduler.register(job);
  }

  return {
    modules,
    guards,
    mount(router) {
      for (const moduleRouter of routers) router.use(moduleRouter);
    },
  };
}
