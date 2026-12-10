import { PERMISSIONS } from '@careconnect/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin } from '../helpers/auth.js';
import { createBooking } from '../helpers/bookings.js';

/**
 * EXPLAIN check over every list query (plan T6.1). The app's real SELECTs are recorded while the
 * list endpoints run; each one is EXPLAINed. On tables that grow without bound, a full scan is
 * only acceptable when MySQL had an index it could have used (`possible_keys`): on the small test
 * database the optimizer may still prefer a scan, but a query with no usable index at all fails.
 */
const LARGE_TABLES = new Set([
  'users',
  'bookings',
  'booking_events',
  'booking_change_proposals',
  'care_requests',
  'notifications',
  'reviews',
  'reports',
  'audit_logs',
  'verifications',
  'refresh_tokens',
]);

describe('list queries use indexes', () => {
  let ctx;
  const queries = [];
  const record = (query) => {
    if (/^select/i.test(query.sql)) queries.push({ sql: query.sql, bindings: query.bindings });
  };

  beforeAll(async () => {
    ctx = buildTestApp();
    const setup = await createBooking(ctx);
    const { agent: admin } = await createAdmin(ctx, [...Object.values(PERMISSIONS)]);
    ctx.db.client.on('query', record);
    const lists = [
      [setup.seeker.agent, '/bookings?status=pending_confirmation'],
      [setup.seeker.agent, '/bookings'],
      [setup.provider.agent, '/bookings'],
      [setup.seeker.agent, `/bookings/${setup.booking.id}/events`],
      [setup.seeker.agent, '/care-requests/sent'],
      [setup.provider.agent, '/care-requests/received'],
      [setup.seeker.agent, '/notifications'],
      [setup.seeker.agent, '/notifications/unread-count'],
      [setup.seeker.agent, '/reviews/mine'],
      [setup.seeker.agent, `/providers/${setup.booking.provider_profile_id}/reviews`],
      [admin, '/admin/users?role=seeker&status=active'],
      [admin, '/admin/users?email=seeker'],
      [admin, '/admin/bookings?status=pending_confirmation'],
      [admin, '/admin/reports?status=open'],
      [admin, '/admin/reviews?status=visible'],
      [admin, '/admin/verifications?status=pending'],
      [admin, '/admin/audit-logs?targetType=user&targetId=1'],
      [admin, '/admin/dashboard'],
    ];
    for (const [agent, path] of lists) await agent.get(`/api/v1${path}`).expect(200);
    ctx.db.client.removeListener('query', record);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('records the list queries', () => {
    expect(queries.length).toBeGreaterThan(15);
  });

  it('has a usable index for every large table it reads', async () => {
    const problems = [];
    for (const { sql, bindings } of queries) {
      // eslint-disable-next-line no-restricted-syntax -- EXPLAIN of SQL the app itself generated
      const [rows] = await ctx.db.raw('EXPLAIN ' + sql, bindings);
      for (const row of rows) {
        if (!LARGE_TABLES.has(row.table)) continue;
        const scan = row.type === 'ALL' || row.type === 'index';
        if (scan && !row.possible_keys) {
          problems.push(`${row.table}: ${sql.slice(0, 120)}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
