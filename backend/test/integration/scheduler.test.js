import { afterAll, describe, expect, it } from 'vitest';
import { sleep } from '../../src/core/utils/time.js';
import { createLogger } from '../../src/infra/logger.js';
import { createScheduler } from '../../src/jobs/scheduler.js';
import { createAppDb } from '../helpers/db.js';

const logger = createLogger({ level: 'silent' });

describe('job scheduler', () => {
  // Two separate pools stand in for two API instances.
  const dbA = createAppDb();
  const dbB = createAppDb();

  afterAll(async () => {
    await Promise.all([dbA.destroy(), dbB.destroy()]);
  });

  it('runs a job on only one of two instances at a time (GET_LOCK)', async () => {
    let runs = 0;
    const job = {
      name: 'lockTest',
      intervalMs: 60_000,
      run: async () => {
        runs += 1;
        await sleep(300);
        return 'done';
      },
    };
    const a = createScheduler({ db: dbA, logger, lockPrefix: 'cc:test:' }).register(job);
    const b = createScheduler({ db: dbB, logger, lockPrefix: 'cc:test:' }).register(job);

    const outcomes = await Promise.all([a.runNow('lockTest'), b.runNow('lockTest')]);
    expect(outcomes.filter((o) => o.ran)).toHaveLength(1);
    expect(outcomes.find((o) => o.ran).result).toBe('done');
    expect(runs).toBe(1);

    // The lock is released afterwards, so the other instance can run next time.
    const next = await b.runNow('lockTest');
    expect(next.ran).toBe(true);
    expect(runs).toBe(2);
  });

  it('releases the lock when a job throws', async () => {
    const failing = createScheduler({ db: dbA, logger, lockPrefix: 'cc:test:' }).register({
      name: 'failing',
      intervalMs: 60_000,
      run: async () => {
        throw new Error('boom');
      },
    });
    const outcome = await failing.runNow('failing');
    expect(outcome.ran).toBe(false);
    expect(outcome.error.message).toBe('boom');

    const other = createScheduler({ db: dbB, logger, lockPrefix: 'cc:test:' }).register({
      name: 'failing',
      intervalMs: 60_000,
      run: async () => 'ok',
    });
    expect((await other.runNow('failing')).ran).toBe(true);
  });

  it('works in batches until a short batch', async () => {
    const scheduler = createScheduler({ db: dbA, logger, batchSize: 3 });
    const remaining = [3, 3, 1, 9];
    const total = await scheduler.runInBatches(async (limit) => {
      expect(limit).toBe(3);
      return remaining.shift();
    });
    expect(total).toBe(7);
  });

  it('runs on its interval and stops cleanly, waiting for the current run', async () => {
    let runs = 0;
    let finished = 0;
    const scheduler = createScheduler({ db: dbA, logger, lockPrefix: 'cc:test:' }).register({
      name: 'ticker',
      intervalMs: 50,
      runOnStart: true,
      run: async () => {
        runs += 1;
        await sleep(30);
        finished += 1;
      },
    });
    scheduler.start();
    await sleep(200);
    await scheduler.stop();
    expect(runs).toBeGreaterThanOrEqual(2);
    expect(finished).toBe(runs);
    await sleep(120);
    expect(runs).toBe(finished);
  });

  it('rejects invalid registrations', () => {
    const scheduler = createScheduler({ db: dbA, logger });
    expect(() => scheduler.register({ name: 'bad name', intervalMs: 1, run: () => {} })).toThrow();
    expect(() => scheduler.register({ name: 'x', intervalMs: 0, run: () => {} })).toThrow();
    scheduler.register({ name: 'x', intervalMs: 1, run: () => {} });
    expect(() => scheduler.register({ name: 'x', intervalMs: 1, run: () => {} })).toThrow();
  });
});
