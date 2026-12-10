import { VERIFICATION_CONSENT } from '@careconnect/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { createAdmin, registerUser } from '../helpers/auth.js';
import {
  approvedProvider,
  createBooking,
  requestPayload,
  verifiedSeeker,
} from '../helpers/bookings.js';
import { PNG } from '../helpers/files.js';
import { seekerProfilePayload } from '../helpers/profiles.js';

/**
 * IDOR sweep (plan T6.1): every route with a path parameter, called by people who do not own
 * the resource, must never succeed. The route list comes from the live app, so a new `:param`
 * route fails this test until it is added to `CASES` (or, if it is meant to be readable by any
 * signed-in member, to `SHARED_READS`).
 */

/** Readable by every signed-in user on purpose: verified providers' public pages. */
const SHARED_READS = ['GET /providers/:profileId', 'GET /providers/:profileId/reviews'];

function listRoutes(app) {
  const routes = [];
  const walk = (stack) => {
    for (const layer of stack) {
      if (layer.route) {
        for (const method of Object.keys(layer.route.methods)) {
          routes.push(`${method.toUpperCase()} ${layer.route.path}`);
        }
      } else if (layer.handle?.stack) walk(layer.handle.stack);
    }
  };
  walk(app.router.stack);
  return routes;
}

describe('IDOR sweep over every :param route', () => {
  let ctx;
  let ids;
  let actors;

  beforeAll(async () => {
    ctx = buildTestApp();

    // Owner side: a booking with an open change proposal, a pending request, a notification,
    // a verification submission, a hidden-able review target and a report.
    const setup = await createBooking(ctx);
    const change = await setup.provider.agent
      .post(`${setup.url}/changes`)
      .send({ hoursPerDay: 5 })
      .expect(201);
    const seeker2 = await verifiedSeeker(ctx);
    const provider2 = await approvedProvider(ctx);
    const pending = await seeker2.agent
      .post('/api/v1/care-requests')
      .send(requestPayload(provider2.profileId))
      .expect(201);
    const [notification] = await ctx
      .db('notifications')
      .where({ user_id: setup.seeker.user.id })
      .limit(1);

    const applicant = await registerUser(ctx, { role: 'seeker' });
    await applicant.agent
      .put('/api/v1/seekers/me/profile')
      .send(seekerProfilePayload())
      .expect(200);
    const verification = await applicant.agent
      .post('/api/v1/verification')
      .field('documentType', 'pan')
      .field('consent', 'true')
      .field('consentVersion', VERIFICATION_CONSENT.version)
      .attach('document', PNG, { filename: 'doc.png' })
      .attach('livePhoto', PNG, { filename: 'me.png' })
      .expect(201);

    const report = await setup.seeker.agent
      .post('/api/v1/reports')
      .send({ bookingId: setup.booking.id, reason: 'other', details: 'Testing the IDOR sweep.' })
      .expect(201);
    const { user: otherAdmin } = await createAdmin(ctx, ['users.read']);
    // A review row (inserted directly: the booking need not be completed for an access check).
    const [reviewId] = await ctx.db('reviews').insert({
      booking_id: setup.booking.id,
      seeker_id: setup.seeker.user.id,
      provider_id: setup.provider.user.id,
      provider_profile_id: setup.booking.provider_profile_id,
      rating: 4,
    });

    ids = {
      booking: setup.booking.id,
      change: change.body.data.id,
      request: pending.body.data.id,
      notification: notification.id,
      verification: verification.body.data.id,
      report: report.body.data.id,
      review: reviewId,
      member: setup.seeker.user.id,
      admin: otherAdmin.id,
    };

    actors = {
      seeker: (await verifiedSeeker(ctx)).agent,
      provider: (await approvedProvider(ctx)).agent,
      admin: (await createAdmin(ctx, [])).agent,
    };
  });

  afterAll(async () => {
    await ctx.close();
  });

  const reason = { reason: 'Access check' };
  /** `route → [path, body]`, using resources the actors do not own. */
  const CASES = () => ({
    'PATCH /admin/admins/:id/permissions': [
      `/admin/admins/${ids.admin}/permissions`,
      { permissions: [] },
    ],
    'GET /admin/users/:id': [`/admin/users/${ids.member}`],
    'POST /admin/users/:id/suspend': [`/admin/users/${ids.member}/suspend`, reason],
    'POST /admin/users/:id/reactivate': [`/admin/users/${ids.member}/reactivate`, reason],
    'POST /admin/users/:id/delete': [`/admin/users/${ids.member}/delete`, reason],
    'GET /admin/verifications/:id': [`/admin/verifications/${ids.verification}`],
    'GET /admin/verifications/:id/files/:kind': [
      `/admin/verifications/${ids.verification}/files/document`,
    ],
    'POST /admin/verifications/:id/decision': [
      `/admin/verifications/${ids.verification}/decision`,
      { decision: 'approved' },
    ],
    'GET /bookings/:id': [`/bookings/${ids.booking}`],
    'GET /bookings/:id/events': [`/bookings/${ids.booking}/events`],
    'POST /bookings/:id/confirm': [`/bookings/${ids.booking}/confirm`],
    'POST /bookings/:id/start': [`/bookings/${ids.booking}/start`],
    'POST /bookings/:id/complete': [`/bookings/${ids.booking}/complete`],
    'POST /bookings/:id/cancel': [`/bookings/${ids.booking}/cancel`, reason],
    'PATCH /bookings/:id/requirements': [
      `/bookings/${ids.booking}/requirements`,
      { emergencyInstructions: 'Call me' },
    ],
    'PATCH /bookings/:id/payment-status': [
      `/bookings/${ids.booking}/payment-status`,
      { paymentStatus: 'paid' },
    ],
    'POST /bookings/:id/changes': [`/bookings/${ids.booking}/changes`, { hoursPerDay: 6 }],
    'POST /bookings/:id/changes/:changeId/accept': [
      `/bookings/${ids.booking}/changes/${ids.change}/accept`,
    ],
    'POST /bookings/:id/changes/:changeId/reject': [
      `/bookings/${ids.booking}/changes/${ids.change}/reject`,
    ],
    'GET /care-requests/:id': [`/care-requests/${ids.request}`],
    'POST /care-requests/:id/cancel': [`/care-requests/${ids.request}/cancel`],
    'POST /care-requests/:id/accept': [`/care-requests/${ids.request}/accept`, {}],
    'POST /care-requests/:id/reject': [`/care-requests/${ids.request}/reject`, {}],
    'POST /bookings/:id/review': [`/bookings/${ids.booking}/review`, { rating: 5 }],
    'GET /bookings/:id/review': [`/bookings/${ids.booking}/review`],
    'POST /admin/reviews/:id/hide': [`/admin/reviews/${ids.review}/hide`, reason],
    'POST /admin/reviews/:id/restore': [`/admin/reviews/${ids.review}/restore`],
    'POST /admin/reports/:id/resolve': [
      `/admin/reports/${ids.report}/resolve`,
      { status: 'resolved' },
    ],
    'POST /notifications/:id/read': [`/notifications/${ids.notification}/read`],
    'GET /files/signed/:token': ['/files/signed/not-a-valid-token'],
  });

  it('covers every parameterised route', () => {
    const routes = listRoutes(ctx.app).filter((route) => route.includes(':'));
    const known = new Set([...Object.keys(CASES()), ...SHARED_READS]);
    expect(routes.filter((route) => !known.has(route))).toEqual([]);
  });

  it('never lets a non-owner read or change another member’s resource', async () => {
    const failures = [];
    for (const [route, [path, body]] of Object.entries(CASES())) {
      const method = route.split(' ')[0].toLowerCase();
      for (const [who, agent] of [...Object.entries(actors), ['anonymous', request(ctx.app)]]) {
        const call = agent[method](`/api/v1${path}`);
        const res = await (body ? call.send(body) : call);
        if (res.status < 400 || res.status >= 500) failures.push(`${who} ${route} → ${res.status}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('leaves the owners’ resources untouched', async () => {
    const booking = await ctx.db('bookings').where({ id: ids.booking }).first();
    expect(booking.status).toBe('pending_confirmation');
    expect(booking.payment_status).toBe('unpaid');
    const req = await ctx.db('care_requests').where({ id: ids.request }).first();
    expect(req.status).toBe('pending');
    const user = await ctx.db('users').where({ id: ids.member }).first();
    expect(user.status).toBe('active');
    const review = await ctx.db('reviews').where({ id: ids.review }).first();
    expect(review.status).toBe('visible');
  });
});
