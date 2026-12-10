import { PERMISSIONS } from '@careconnect/shared';
import { Router } from 'express';
import { ok } from '../../core/http/index.js';

export const DASHBOARD_CACHE_KEY = 'admin:dashboard:v1';
export const DASHBOARD_TTL_SECONDS = 60;

/** `[{ key, n }]` → `{ key: n }` with numbers. */
const tally = (rows, key) => Object.fromEntries(rows.map((row) => [row[key], Number(row.n)]));

/**
 * Admin dashboard counts (plan T5.2). A read model: it reads other modules' tables with
 * `GROUP BY` queries that the existing `(status, created_at)` indexes cover, and caches the
 * result for 60 seconds. Nothing imports it.
 */
export function createAdminDashboardModule({ db, cache }) {
  async function compute() {
    const [users, verifications, bookings, reports, requests] = await Promise.all([
      db('users').select('role', 'status').count({ n: '*' }).groupBy('role', 'status'),
      db('verifications').select('status').count({ n: '*' }).groupBy('status'),
      db('bookings').select('status').count({ n: '*' }).groupBy('status'),
      db('reports').select('status').count({ n: '*' }).groupBy('status'),
      db('care_requests').select('status').count({ n: '*' }).groupBy('status'),
    ]);
    const byRole = {};
    for (const row of users) {
      byRole[row.role] ??= {};
      byRole[row.role][row.status] = Number(row.n);
    }
    const verificationCounts = tally(verifications, 'status');
    const reportCounts = tally(reports, 'status');
    return {
      users: byRole,
      verifications: verificationCounts,
      pendingVerifications: verificationCounts.pending ?? 0,
      bookings: tally(bookings, 'status'),
      careRequests: tally(requests, 'status'),
      reports: reportCounts,
      openReports: (reportCounts.open ?? 0) + (reportCounts.reviewing ?? 0),
      generatedAt: new Date().toISOString(),
    };
  }

  const service = {
    async get() {
      const cached = await cache.get(DASHBOARD_CACHE_KEY);
      if (cached) return cached;
      const fresh = await compute();
      await cache.set(DASHBOARD_CACHE_KEY, fresh, DASHBOARD_TTL_SECONDS);
      return fresh;
    },
  };

  return {
    service,
    createRouter(guards) {
      const router = Router();
      router.get(
        '/admin/dashboard',
        guards.authenticate,
        guards.requireRole('admin'),
        guards.requirePermission(PERMISSIONS.ANALYTICS_READ),
        async (_req, res) => ok(res, await service.get()),
      );
      return router;
    },
  };
}
