import { EVENTS } from '@careconnect/shared';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createReviewsRepository } from './reviews.repository.js';

const isDuplicate = (err) => err?.code === 'ER_DUP_ENTRY';

export function toReviewDto(row, { admin = false } = {}) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    providerProfileId: row.provider_profile_id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    ...(admin && {
      seekerId: row.seeker_id,
      providerId: row.provider_id,
      status: row.status,
      moderatedBy: row.moderated_by,
      moderationReason: row.moderation_reason,
    }),
  };
}

/**
 * Reviews (plan §6.10, fixes D3). Creating a review and the provider's rating totals change in one
 * transaction; hiding or restoring one applies the reverse or the same delta.
 */
export function createReviewsService({ db, eventBus, bookings, providerProfiles, audit }) {
  const repo = createReviewsRepository(db);
  const ratingChanged = (profileId) =>
    eventBus?.emit(EVENTS.PROVIDER_PROFILE_UPDATED, { profileId, reason: 'rating' });

  async function setVisibility(actor, id, { to, reason }, request) {
    const from = to === 'hidden' ? 'visible' : 'hidden';
    const row = await withTransaction(db, async (trx) => {
      const review = await repo.findById(id, trx);
      if (!review) throw new NotFoundError('Review not found');
      const changed = await repo.setStatus(
        id,
        from,
        { status: to, moderated_by: actor.id, moderation_reason: reason ?? null },
        trx,
      );
      if (!changed) throw new ConflictError(`The review is already ${to}`, { code: 'NO_CHANGE' });
      const sign = to === 'hidden' ? -1 : 1;
      await providerProfiles.applyRatingDelta(
        review.provider_profile_id,
        { sum: sign * review.rating, count: sign },
        trx,
      );
      await audit.record(
        {
          actor,
          action: to === 'hidden' ? 'review.hidden' : 'review.restored',
          targetType: 'review',
          targetId: id,
          request,
          meta: { reason },
        },
        trx,
      );
      return repo.findById(id, trx);
    });
    ratingChanged(row.provider_profile_id);
    return toReviewDto(row, { admin: true });
  }

  return {
    async create(user, bookingId, { rating, comment }) {
      const row = await withTransaction(db, async (trx) => {
        const booking = await bookings.getRow(bookingId, trx);
        if (!booking || (booking.seeker_id !== user.id && booking.provider_id !== user.id)) {
          throw new NotFoundError('Booking not found');
        }
        if (booking.seeker_id !== user.id) {
          throw new ForbiddenError('Only the family can review a booking', { code: 'NOT_ALLOWED' });
        }
        if (booking.status !== 'completed') {
          throw new ConflictError('You can review a booking once it is completed', {
            code: 'BOOKING_NOT_COMPLETED',
          });
        }
        try {
          const id = await repo.insert(
            {
              booking_id: booking.id,
              seeker_id: booking.seeker_id,
              provider_id: booking.provider_id,
              provider_profile_id: booking.provider_profile_id,
              rating,
              comment,
            },
            trx,
          );
          await providerProfiles.applyRatingDelta(
            booking.provider_profile_id,
            { sum: rating, count: 1 },
            trx,
          );
          return repo.findById(id, trx);
        } catch (err) {
          if (isDuplicate(err))
            throw new ConflictError('You already reviewed this booking', {
              code: 'ALREADY_REVIEWED',
            });
          throw err;
        }
      });
      ratingChanged(row.provider_profile_id);
      return toReviewDto(row);
    },

    /** The caller's review of a booking they are party to, or null. */
    async forBooking(user, bookingId) {
      const booking = await bookings.getRow(bookingId);
      if (!booking || (booking.seeker_id !== user.id && booking.provider_id !== user.id)) {
        throw new NotFoundError('Booking not found');
      }
      const review = await repo.findByBooking(bookingId);
      // The author always sees their review; the provider only while it is visible.
      const shown = review && (review.status === 'visible' || booking.seeker_id === user.id);
      return shown ? toReviewDto(review) : null;
    },

    async mine(user, { cursor, limit }) {
      const page = await repo.list({ where: { seeker_id: user.id }, cursor, limit });
      return {
        items: page.items.map((row) => ({ ...toReviewDto(row), hidden: row.status === 'hidden' })),
        nextCursor: page.nextCursor,
      };
    },

    async forProvider(profileId, { cursor, limit }) {
      const page = await repo.list({
        where: { provider_profile_id: profileId, status: 'visible' },
        cursor,
        limit,
      });
      return { items: page.items.map((row) => toReviewDto(row)), nextCursor: page.nextCursor };
    },

    async adminList({ status, cursor, limit }) {
      const page = await repo.list({ where: status ? { status } : {}, cursor, limit });
      return {
        items: page.items.map((row) => toReviewDto(row, { admin: true })),
        nextCursor: page.nextCursor,
      };
    },

    hide: (actor, id, reason, request) =>
      setVisibility(actor, id, { to: 'hidden', reason }, request),
    restore: (actor, id, request) => setVisibility(actor, id, { to: 'visible' }, request),
  };
}
