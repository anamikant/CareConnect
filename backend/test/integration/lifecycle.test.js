import { describe, expect, it } from 'vitest';
import { sleep } from '../../src/core/utils/time.js';
import { createScheduler } from '../../src/jobs/scheduler.js';
import { createShutdown } from '../../src/lifecycle.js';
import { buildTestApp } from '../helpers/app.js';

describe('graceful shutdown', () => {
  it('stops jobs, closes the server, then destroys the pool, once', async () => {
    const { app, db, logger } = buildTestApp();
    const order = [];
    let jobFinished = false;
    const scheduler = createScheduler({ db, logger, lockPrefix: 'cc:test:' }).register({
      name: 'slow',
      intervalMs: 60_000,
      run: async () => {
        await sleep(150);
        jobFinished = true;
      },
    });
    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const running = scheduler.runNow('slow');
    await sleep(20);

    const wrapped = {
      stop: async () => {
        await scheduler.stop();
        order.push(`jobs stopped (finished=${jobFinished})`);
      },
    };
    server.on('close', () => order.push('server closed'));
    const pool = {
      destroy: async () => {
        order.push('pool destroyed');
        await db.destroy();
      },
    };

    const shutdown = createShutdown({ scheduler: wrapped, server, db: pool, logger });
    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);
    await running;

    expect(order).toEqual(['jobs stopped (finished=true)', 'server closed', 'pool destroyed']);
    expect(server.listening).toBe(false);
  });
});
