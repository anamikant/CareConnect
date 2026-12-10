import { createVerificationRouter } from './verification.routes.js';
import { createVerificationService } from './verification.service.js';

export const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Public API of the verification module.
 * @param {object} deps App deps plus `users`, `files`, `audit`, `seekerProfiles` and
 *   `providerProfiles` (services).
 */
export function createVerificationModule(deps) {
  const service = createVerificationService(deps);
  return {
    service,
    createRouter: (guards) => createVerificationRouter({ service, guards, logger: deps.logger }),
    /** Daily job (plan §6.14): deletes verification files after retention, expires approvals. */
    retentionJob: {
      name: 'verificationRetention',
      intervalMs: RETENTION_INTERVAL_MS,
      async run({ logger, runInBatches }) {
        const purged = await runInBatches((limit) => service.purgeFiles(limit));
        const expired = await runInBatches((limit) =>
          deps.providerProfiles.expireVerifications(limit),
        );
        logger.info({ purged, expired }, 'verification retention finished');
        return { purged, expired };
      },
    },
  };
}
