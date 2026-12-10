import { EVENTS } from '@careconnect/shared';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { haversineMeters, snapToGrid } from '../../db/spatial.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createCareRequestsRepository } from './careRequests.repository.js';
import { toCareRequestDto } from './careRequests.serializer.js';

const HOUR_MS = 60 * 60 * 1000;
const isDuplicate = (err) => err?.code === 'ER_DUP_ENTRY';
const conflict = (message, code) => new ConflictError(message, { code });

/**
 * Care requests (plan §6.7, A11, A20). Creating checks the provider, the seeker's verification,
 * distance and the open-request cap; accepting is one transaction (conditional UPDATE, booking
 * insert, link) and events go out only after the commit.
 */
export function createCareRequestsService(deps) {
  const { db, env, eventBus, users, seekerProfiles, providerProfiles, bookings } = deps;
  const repo = createCareRequestsRepository(db);
  const { careRequestTtlHours, maxOpenRequestsPerSeeker, requireSeekerVerification } = env.rules;

  const payload = (row, extra = {}) => ({
    requestId: row.id,
    seekerId: row.seeker_id,
    providerId: row.provider_id,
    ...extra,
  });
  const emitExpired = (rows) =>
    rows.forEach((row) => eventBus?.emit(EVENTS.CARE_REQUEST_EXPIRED, payload(row)));

  async function views(rows, viewerRole) {
    if (!rows.length) return [];
    const [people, seekers, providers] = await Promise.all([
      users.findManyByIds(rows.flatMap((row) => [row.seeker_id, row.provider_id])),
      viewerRole === 'provider' ? seekerProfiles.getMany(rows.map((row) => row.seeker_id)) : [],
      Promise.all(
        [...new Set(rows.map((row) => row.provider_profile_id))].map((id) =>
          providerProfiles.getRowById(id),
        ),
      ),
    ]);
    const seekerById = new Map((seekers ?? []).map((row) => [row.user_id, row]));
    const providerById = new Map(providers.filter(Boolean).map((row) => [row.id, row]));
    return rows.map((row) =>
      toCareRequestDto(row, {
        viewerRole,
        seekerUser: people.get(row.seeker_id),
        providerUser: people.get(row.provider_id),
        seekerSummary: seekerById.has(row.seeker_id)
          ? seekerProfiles.summary(seekerById.get(row.seeker_id))
          : null,
        providerProfile: providerById.get(row.provider_profile_id),
      }),
    );
  }

  async function forParty(id, user, trx) {
    const row = await repo.findById(id, trx);
    const isParty = row && (user.role === 'seeker' ? row.seeker_id : row.provider_id) === user.id;
    if (!isParty) throw new NotFoundError('Care request not found');
    return row;
  }

  /** After a conditional UPDATE changed nothing: why? */
  async function explain(id, user) {
    const row = await forParty(id, user);
    if (row.status === 'pending' && new Date(row.expires_at).getTime() <= Date.now()) {
      return conflict('This request has expired', 'REQUEST_EXPIRED');
    }
    return conflict(`This request was already ${row.status}`, 'REQUEST_CLOSED');
  }

  return {
    async create(user, input) {
      const [seeker, provider] = await Promise.all([
        seekerProfiles.getRow(user.id),
        providerProfiles.getRowById(input.providerProfileId),
      ]);
      if (!seeker?.completed_at || seeker.latitude === null) {
        throw conflict('Complete your profile before sending care requests', 'PROFILE_INCOMPLETE');
      }
      if (requireSeekerVerification && seeker.verification_status !== 'approved') {
        throw new ForbiddenError('Verify your identity before sending care requests', {
          code: 'VERIFICATION_REQUIRED',
        });
      }
      const expiresAt = provider?.verification_expires_at
        ? new Date(provider.verification_expires_at).getTime()
        : Infinity;
      if (!provider || provider.verification_status !== 'approved' || expiresAt <= Date.now()) {
        throw new NotFoundError('Provider not found');
      }
      if (!provider.is_available || provider.latitude === null) {
        throw conflict('This carer is not taking bookings right now', 'PROVIDER_UNAVAILABLE');
      }
      // Same grid-snapped provider point as search, so a seeker moving their own address cannot
      // probe the exact location through OUT_OF_RANGE (plan §8.4).
      const distanceM = haversineMeters(
        { lat: Number(seeker.latitude), lng: Number(seeker.longitude) },
        snapToGrid({ lat: Number(provider.latitude), lng: Number(provider.longitude) }),
      );
      if (distanceM > provider.max_travel_km * 1000) {
        throw conflict('This carer does not travel to your address', 'OUT_OF_RANGE');
      }

      const { id, expired } = await withTransaction(db, async (trx) => {
        const expiredIds = await repo.expireOverdueForPair(user.id, provider.user_id, trx);
        if ((await repo.countOpenForSeeker(user.id, trx)) >= maxOpenRequestsPerSeeker) {
          throw conflict(
            `You can have at most ${maxOpenRequestsPerSeeker} open requests`,
            'TOO_MANY_OPEN_REQUESTS',
          );
        }
        try {
          const newId = await repo.insert(
            {
              seeker_id: user.id,
              provider_id: provider.user_id,
              provider_profile_id: provider.id,
              start_date: input.startDate,
              duration_days: input.durationDays,
              hours_per_day: input.hoursPerDay,
              proposed_hourly_rate: input.proposedHourlyRate ?? null,
              provider_rate_at_request: provider.hourly_rate,
              currency: provider.currency ?? 'INR',
              care_types: JSON.stringify(input.careTypes),
              description: input.description,
              service_city: seeker.city,
              service_latitude: seeker.latitude,
              service_longitude: seeker.longitude,
              expires_at: new Date(Date.now() + careRequestTtlHours * HOUR_MS),
            },
            trx,
          );
          return { id: newId, expired: expiredIds };
        } catch (err) {
          if (isDuplicate(err))
            throw conflict('You already have an open request with this carer', 'REQUEST_PENDING');
          throw err;
        }
      });
      emitExpired(
        expired.map((expiredId) => ({
          id: expiredId,
          seeker_id: user.id,
          provider_id: provider.user_id,
        })),
      );
      const row = await repo.findById(id);
      eventBus?.emit(EVENTS.CARE_REQUEST_CREATED, payload(row));
      return (await views([row], 'seeker'))[0];
    },

    async list(user, { status, cursor, limit }) {
      const column = user.role === 'provider' ? 'provider_id' : 'seeker_id';
      const page = await repo.listFor({ column, userId: user.id, status, cursor, limit });
      return { items: await views(page.items, user.role), nextCursor: page.nextCursor };
    },

    async get(id, user) {
      return (await views([await forParty(id, user)], user.role))[0];
    },

    async cancel(id, user) {
      const changed = await repo.respond({
        id,
        partyColumn: 'seeker_id',
        partyId: user.id,
        to: 'cancelled',
        live: false,
      });
      if (!changed) throw await explain(id, user);
      const row = await repo.findById(id);
      eventBus?.emit(EVENTS.CARE_REQUEST_CANCELLED, payload(row));
      return (await views([row], 'seeker'))[0];
    },

    async reject(id, user, { note } = {}) {
      const changed = await repo.respond({
        id,
        partyColumn: 'provider_id',
        partyId: user.id,
        to: 'rejected',
        columns: { response_note: note ?? null },
      });
      if (!changed) throw await explain(id, user);
      const row = await repo.findById(id);
      eventBus?.emit(EVENTS.CARE_REQUEST_REJECTED, payload(row));
      return (await views([row], 'provider'))[0];
    },

    /** One transaction: conditional accept, booking insert, link (plan A11, A12). */
    async accept(id, user, { note } = {}) {
      const result = await withTransaction(db, async (trx) => {
        const changed = await repo.respond(
          {
            id,
            partyColumn: 'provider_id',
            partyId: user.id,
            to: 'accepted',
            columns: { response_note: note ?? null },
          },
          trx,
        );
        if (!changed) return null;
        const request = await repo.findById(id, trx);
        const seeker = await seekerProfiles.getRow(request.seeker_id, trx);
        const booking = await bookings.createFromAcceptedRequest(
          {
            ...request,
            service_address_line1: seeker?.address_line1 ?? null,
            service_address_line2: seeker?.address_line2 ?? null,
            service_state: seeker?.state ?? null,
            service_postal_code: seeker?.postal_code ?? null,
          },
          trx,
        );
        await repo.setBooking(id, booking.id, trx);
        return { booking, request: { ...request, booking_id: booking.id } };
      });
      if (!result) throw await explain(id, user);
      eventBus?.emit(
        EVENTS.CARE_REQUEST_ACCEPTED,
        payload(result.request, { bookingId: result.booking.id }),
      );
      bookings.announceCreated(result.booking, user.id);
      return (await views([result.request], 'provider'))[0];
    },

    /** The `expireCareRequests` job body: one batch; returns the rows handled. */
    async expireBatch(limit) {
      const rows = await withTransaction(db, async (trx) => {
        const due = await repo.overdue(limit, trx);
        if (due.length)
          await repo.markExpired(
            due.map((row) => row.id),
            trx,
          );
        return due;
      });
      emitExpired(rows);
      return rows.length;
    },

    purge: (limit) => repo.purgeExpired(new Date(Date.now() - 30 * 24 * HOUR_MS), limit),
  };
}
