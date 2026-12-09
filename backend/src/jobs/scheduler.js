import { JOB_BATCH_SIZE } from '../config/constants.js';

/**
 * Interval job runner (plan §6.14, replacing MongoDB TTL indexes).
 *
 * Every run takes `GET_LOCK(name, 0)` on a dedicated connection, so across N API instances only
 * one runs a given job at a time; the others skip that tick. MySQL locks belong to the session,
 * which is why the lock is taken and released on the same pooled connection. Runs of one job never
 * overlap within an instance either (each run schedules the next one when it finishes).
 */

const MAX_LOCK_NAME = 64;

/**
 * @param {object} deps
 * @param {import('knex').Knex} deps.db
 * @param {import('pino').Logger} deps.logger
 * @param {string} [deps.lockPrefix] Lock names are `<prefix><database>:<job>`.
 * @param {number} [deps.batchSize]
 */
export function createScheduler({
  db,
  logger,
  lockPrefix = 'cc:job:',
  batchSize = JOB_BATCH_SIZE,
}) {
  const jobs = new Map();
  const inFlight = new Set();
  let running = false;
  let stopping = false;
  const database = db.client.config.connection?.database ?? 'db';

  function register({ name, intervalMs, run, runOnStart = false }) {
    if (!/^[A-Za-z0-9_.-]+$/.test(name ?? '')) throw new TypeError(`Invalid job name "${name}"`);
    if (jobs.has(name)) throw new Error(`Job "${name}" is already registered`);
    if (!(intervalMs > 0)) throw new TypeError(`Job "${name}" needs a positive intervalMs`);
    if (typeof run !== 'function') throw new TypeError(`Job "${name}" needs a run function`);
    const lockName = `${lockPrefix}${database}:${name}`;
    if (lockName.length > MAX_LOCK_NAME) throw new Error(`Lock name "${lockName}" is too long`);
    jobs.set(name, { name, intervalMs, run, runOnStart, lockName, timer: null });
    return api;
  }

  /** Calls `step(limit)` until it handles fewer than `limit` rows or the scheduler stops. */
  async function runInBatches(step) {
    let total = 0;
    for (;;) {
      const handled = await step(batchSize);
      total += handled;
      if (handled < batchSize || stopping) return total;
    }
  }

  async function withLock(job, fn) {
    const conn = await db.client.acquireConnection();
    try {
      const [rows] = await db
        .raw('SELECT GET_LOCK(?, 0) AS acquired', [job.lockName])
        .connection(conn);
      if (Number(rows[0].acquired) !== 1) return { ran: false };
      try {
        return { ran: true, result: await fn() };
      } finally {
        await db.raw('SELECT RELEASE_LOCK(?)', [job.lockName]).connection(conn);
      }
    } finally {
      await db.client.releaseConnection(conn);
    }
  }

  /** Runs one job now under its lock. Resolves to `{ ran: false }` when another holder has it. */
  function runNow(name) {
    const job = jobs.get(name);
    if (!job) return Promise.reject(new Error(`Unknown job "${name}"`));
    const log = logger.child({ job: name });
    const started = Date.now();
    const promise = withLock(job, () => job.run({ db, logger: log, runInBatches }))
      .then((outcome) => {
        if (outcome.ran) log.debug({ ms: Date.now() - started }, 'job finished');
        else log.debug('job skipped, another instance holds the lock');
        return outcome;
      })
      .catch((err) => {
        log.error({ err }, 'job failed');
        return { ran: false, error: err };
      });
    inFlight.add(promise);
    promise.finally(() => inFlight.delete(promise));
    return promise;
  }

  function schedule(job, delay) {
    job.timer = setTimeout(async () => {
      job.timer = null;
      if (stopping) return;
      await runNow(job.name);
      if (!stopping) schedule(job, job.intervalMs);
    }, delay);
    job.timer.unref?.();
  }

  function start() {
    if (running) return api;
    running = true;
    stopping = false;
    for (const job of jobs.values()) schedule(job, job.runOnStart ? 0 : job.intervalMs);
    logger.info({ jobs: [...jobs.keys()] }, 'scheduler started');
    return api;
  }

  /** Stops scheduling and waits for runs in progress (batch loops end after their current batch). */
  async function stop() {
    stopping = true;
    running = false;
    for (const job of jobs.values()) {
      if (job.timer) clearTimeout(job.timer);
      job.timer = null;
    }
    await Promise.allSettled([...inFlight]);
  }

  const api = { register, start, stop, runNow, runInBatches, jobNames: () => [...jobs.keys()] };
  return api;
}
