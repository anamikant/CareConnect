/**
 * `purgeExpired` (plan §6.14): every hour, deletes rows that are no longer needed. Modules
 * contribute steps `{ name, run(limit) → deletedCount }`; each step runs in batches of 500.
 */
export const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export function purgeExpiredJob(steps) {
  return {
    name: 'purgeExpired',
    intervalMs: PURGE_INTERVAL_MS,
    async run({ logger, runInBatches }) {
      const deleted = {};
      for (const step of steps) {
        deleted[step.name] = await runInBatches((limit) => step.run(limit));
      }
      logger.info({ deleted }, 'purged expired rows');
      return deleted;
    },
  };
}
