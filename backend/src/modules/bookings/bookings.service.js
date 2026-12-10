import { EVENTS } from '@careconnect/shared';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { dateOnly, json } from '../../core/utils/rows.js';
import { withTransaction } from '../../db/withTransaction.js';
import {
  CHANGEABLE,
  endDateFor,
  PAYMENT_EDITABLE,
  partyRole,
  REQUIREMENTS_EDITABLE,
  totalFor,
  TRANSITIONS,
} from './booking.stateMachine.js';
import { createBookingsRepository } from './bookings.repository.js';
import {
  toAdminBookingDto,
  toBookingDto,
  toBookingEventDto,
  toProposalDto,
} from './bookings.serializer.js';

export const PROPOSAL_TTL_MS = 48 * 60 * 60 * 1000;
const PARTY_COLUMN = { seeker: 'seeker_id', provider: 'provider_id' };
const TERM_COLUMNS = {
  hourlyRate: 'hourly_rate',
  hoursPerDay: 'hours_per_day',
  durationDays: 'duration_days',
  startDate: 'start_date',
  schedule: 'schedule',
};
const isDuplicate = (err) => err?.code === 'ER_DUP_ENTRY';

const conflict = (message, code) => new ConflictError(message, { code });

/**
 * Bookings (plan §6.8, §6.9, A12). A booking is created only inside the care request accept
 * transaction; afterwards every change is a version-checked conditional UPDATE plus a
 * `booking_events` row in the same transaction. Events go out after the commit.
 */
export function createBookingsService({ db, users, eventBus }) {
  const repo = createBookingsRepository(db);

  const eventPayload = (row, actorId, extra = {}) => ({
    bookingId: row.id,
    bookingNumber: row.booking_number,
    seekerId: row.seeker_id,
    providerId: row.provider_id,
    actorId,
    ...extra,
  });

  /** The booking if `user` is a party, else 404 (no hint that it exists). */
  async function forParty(id, user, trx) {
    const row = await repo.findById(id, trx);
    const role = row && partyRole(row, user.id);
    if (!role) throw new NotFoundError('Booking not found');
    return { row, role };
  }

  async function view(row, viewerRole) {
    const [people, openProposal] = await Promise.all([
      users.findManyByIds([row.seeker_id, row.provider_id]),
      repo.openProposal(row.id),
    ]);
    return toBookingDto(row, { viewerRole, users: people, openProposal });
  }

  function addEvent(row, { user, type, from, to, diff }, trx) {
    return repo.insertEvent(
      {
        booking_id: row.id,
        actor_id: user?.id ?? null,
        actor_role: user?.role ?? 'system',
        type,
        from_status: from ?? null,
        to_status: to ?? null,
        diff: diff ? JSON.stringify(diff) : null,
      },
      trx,
    );
  }

  return {
    /**
     * Creates the booking for an accepted care request. **Only called inside the accept
     * transaction**; the caller emits `booking.created` after its commit.
     * @param {object} request care_requests row (plus optional `service_address` fields)
     */
    async createFromAcceptedRequest(request, trx) {
      const hourlyRate = request.proposed_hourly_rate ?? request.provider_rate_at_request;
      const startDate = dateOnly(request.start_date);
      const id = await repo.insert(
        {
          request_id: request.id,
          seeker_id: request.seeker_id,
          provider_id: request.provider_id,
          provider_profile_id: request.provider_profile_id,
          start_date: startDate,
          end_date: endDateFor(startDate, request.duration_days),
          duration_days: request.duration_days,
          hours_per_day: request.hours_per_day,
          hourly_rate: hourlyRate,
          total_amount: totalFor({
            hourlyRate,
            hoursPerDay: request.hours_per_day,
            durationDays: request.duration_days,
          }),
          currency: request.currency ?? 'INR',
          description: request.description ?? null,
          service_requirements: JSON.stringify(json(request.care_types, [])),
          service_address_line1: request.service_address_line1 ?? null,
          service_address_line2: request.service_address_line2 ?? null,
          service_city: request.service_city ?? null,
          service_state: request.service_state ?? null,
          service_postal_code: request.service_postal_code ?? null,
          service_latitude: request.service_latitude ?? null,
          service_longitude: request.service_longitude ?? null,
        },
        trx,
      );
      const row = await repo.findById(id, trx);
      await addEvent(
        row,
        { user: { id: request.provider_id, role: 'provider' }, type: 'created', to: row.status },
        trx,
      );
      return row;
    },

    /** `booking.created` for a committed booking (called by careRequests after its commit). */
    announceCreated(row, actorId) {
      eventBus?.emit(
        EVENTS.BOOKING_CREATED,
        eventPayload(row, actorId, { requestId: row.request_id }),
      );
    },

    async list(user, { status, cursor, limit }) {
      const page = await repo.listForParty({
        userId: user.id,
        role: user.role,
        status,
        cursor,
        limit,
      });
      const people = await users.findManyByIds(
        page.items.flatMap((row) => [row.seeker_id, row.provider_id]),
      );
      return {
        items: page.items.map((row) => toBookingDto(row, { viewerRole: user.role, users: people })),
        nextCursor: page.nextCursor,
      };
    },

    async get(id, user) {
      const { row, role } = await forParty(id, user);
      return view(row, role);
    },

    async events(id, user) {
      await forParty(id, user);
      return (await repo.listEvents(id)).map(toBookingEventDto);
    },

    /** confirm | start | complete | cancel (plan §6.9). */
    async transition(action, id, user, { reason } = {}) {
      const rule = TRANSITIONS[action];
      const result = await withTransaction(db, async (trx) => {
        const { row, role } = await forParty(id, user, trx);
        if (!rule.roles.includes(role)) {
          throw new ForbiddenError(`The ${role} cannot ${action} this booking`, {
            code: 'NOT_ALLOWED',
          });
        }
        if (!rule.from.includes(row.status)) {
          throw conflict(
            `A ${row.status.replace('_', ' ')} booking cannot be ${rule.to.replace('_', ' ')}`,
            'INVALID_TRANSITION',
          );
        }
        const columns =
          action === 'cancel'
            ? { cancelled_by: user.id, cancel_reason: reason, cancelled_at: new Date() }
            : {};
        const changed = await repo.transition(
          {
            id,
            from: row.status,
            to: rule.to,
            version: row.version,
            partyColumn: PARTY_COLUMN[role],
            partyId: user.id,
            startDateReached: rule.requiresStartDateReached,
            columns,
          },
          trx,
        );
        if (!changed) {
          const fresh = await repo.findById(id, trx);
          if (
            rule.requiresStartDateReached &&
            fresh.status === row.status &&
            fresh.version === row.version
          ) {
            throw conflict('Care cannot start before the start date', 'TOO_EARLY');
          }
          throw conflict(
            'The booking was changed at the same time. Reload and try again',
            'CONCURRENT_UPDATE',
          );
        }
        await addEvent(
          row,
          {
            user,
            type: rule.eventType,
            from: row.status,
            to: rule.to,
            diff: reason ? { reason } : null,
          },
          trx,
        );
        return repo.findById(id, trx);
      });
      eventBus?.emit(rule.event, eventPayload(result, user.id));
      return view(result, partyRole(result, user.id));
    },

    async proposeChange(id, user, changes) {
      const now = new Date();
      const proposal = await withTransaction(db, async (trx) => {
        const { row } = await forParty(id, user, trx);
        if (!CHANGEABLE.includes(row.status)) {
          throw conflict('Terms can only change before care starts', 'INVALID_TRANSITION');
        }
        await repo.expireOverdueProposal(id, now, trx);
        try {
          const proposalId = await repo.insertProposal(
            {
              booking_id: id,
              proposed_by: user.id,
              changes: JSON.stringify(changes),
              expires_at: new Date(now.getTime() + PROPOSAL_TTL_MS),
            },
            trx,
          );
          await addEvent(
            row,
            { user, type: 'change_proposed', diff: { proposalId, changes } },
            trx,
          );
          return { row, proposalId };
        } catch (err) {
          if (isDuplicate(err))
            throw conflict('This booking already has an open change proposal', 'PROPOSAL_OPEN');
          throw err;
        }
      });
      eventBus?.emit(
        EVENTS.BOOKING_CHANGE_PROPOSED,
        eventPayload(proposal.row, user.id, { proposalId: proposal.proposalId }),
      );
      return toProposalDto(await repo.findProposal(id, proposal.proposalId));
    },

    /** Accept (applies the terms and recalculates the total) or reject an open proposal. */
    async resolveChange(id, changeId, user, accept) {
      const now = new Date();
      const result = await withTransaction(db, async (trx) => {
        const { row } = await forParty(id, user, trx);
        const proposal = await repo.findProposal(id, changeId, trx);
        if (!proposal) throw new NotFoundError('Change proposal not found');
        if (proposal.proposed_by === user.id) {
          throw new ForbiddenError('The other party must answer your proposal', {
            code: 'NOT_ALLOWED',
          });
        }
        if (accept && !CHANGEABLE.includes(row.status)) {
          throw conflict('Terms can only change before care starts', 'INVALID_TRANSITION');
        }
        const resolved = await repo.resolveProposal(
          changeId,
          accept ? 'accepted' : 'rejected',
          user.id,
          now,
          trx,
        );
        if (!resolved) throw conflict('This proposal is no longer open', 'PROPOSAL_CLOSED');

        const changes = json(proposal.changes, {});
        if (!accept) {
          await addEvent(
            row,
            { user, type: 'change_rejected', diff: { proposalId: changeId } },
            trx,
          );
          return row;
        }
        const terms = {
          hourlyRate: changes.hourlyRate ?? row.hourly_rate,
          hoursPerDay: changes.hoursPerDay ?? row.hours_per_day,
          durationDays: changes.durationDays ?? row.duration_days,
          startDate: changes.startDate ?? dateOnly(row.start_date),
        };
        const columns = Object.fromEntries(
          Object.entries(changes).map(([key, value]) => [
            TERM_COLUMNS[key],
            key === 'schedule' ? JSON.stringify(value) : value,
          ]),
        );
        Object.assign(columns, {
          end_date: endDateFor(terms.startDate, terms.durationDays),
          total_amount: totalFor(terms),
        });
        if (!(await repo.updateVersioned(id, row.version, columns, trx))) {
          throw conflict(
            'The booking was changed at the same time. Reload and try again',
            'CONCURRENT_UPDATE',
          );
        }
        const before = {
          hourlyRate: row.hourly_rate,
          totalAmount: row.total_amount,
          startDate: dateOnly(row.start_date),
        };
        await addEvent(
          row,
          {
            user,
            type: 'change_accepted',
            diff: {
              proposalId: changeId,
              before,
              after: { ...changes, totalAmount: columns.total_amount },
            },
          },
          trx,
        );
        return repo.findById(id, trx);
      });
      eventBus?.emit(
        EVENTS.BOOKING_CHANGE_RESOLVED,
        eventPayload(result, user.id, { proposalId: changeId, accepted: accept }),
      );
      return view(result, partyRole(result, user.id));
    },

    async updateRequirements(id, user, { serviceRequirements, emergencyInstructions }) {
      const row = await withTransaction(db, async (trx) => {
        const { row: current, role } = await forParty(id, user, trx);
        if (role !== 'seeker')
          throw new ForbiddenError('Only the family can edit the requirements', {
            code: 'NOT_ALLOWED',
          });
        if (!REQUIREMENTS_EDITABLE.includes(current.status)) {
          throw conflict('This booking can no longer be edited', 'INVALID_TRANSITION');
        }
        const columns = {};
        if (serviceRequirements !== undefined)
          columns.service_requirements = JSON.stringify(serviceRequirements);
        if (emergencyInstructions !== undefined)
          columns.emergency_instructions = emergencyInstructions;
        if (!(await repo.updateVersioned(id, current.version, columns, trx))) {
          throw conflict(
            'The booking was changed at the same time. Reload and try again',
            'CONCURRENT_UPDATE',
          );
        }
        await addEvent(
          current,
          {
            user,
            type: 'requirements_updated',
            diff: { serviceRequirements, emergencyInstructions },
          },
          trx,
        );
        return repo.findById(id, trx);
      });
      return view(row, 'seeker');
    },

    async updatePaymentStatus(id, user, paymentStatus) {
      const row = await withTransaction(db, async (trx) => {
        const { row: current, role } = await forParty(id, user, trx);
        if (role !== 'provider')
          throw new ForbiddenError('Only the carer can update the payment status', {
            code: 'NOT_ALLOWED',
          });
        if (!PAYMENT_EDITABLE.includes(current.status)) {
          throw conflict('The payment status cannot change at this stage', 'INVALID_TRANSITION');
        }
        if (
          !(await repo.updateVersioned(id, current.version, { payment_status: paymentStatus }, trx))
        ) {
          throw conflict(
            'The booking was changed at the same time. Reload and try again',
            'CONCURRENT_UPDATE',
          );
        }
        await addEvent(
          current,
          {
            user,
            type: 'payment_updated',
            diff: { from: current.payment_status, to: paymentStatus },
          },
          trx,
        );
        return repo.findById(id, trx);
      });
      return view(row, 'provider');
    },

    /** For reviews (plan §6.10): the booking row, or null. */
    getRow: (id, trx) => repo.findById(id, trx),

    /** Admin oversight (plan §8.3): minimal fields, no addresses, phones or notes. */
    async adminList(query) {
      const page = await repo.listAll(query);
      return { items: page.items.map(toAdminBookingDto), nextCursor: page.nextCursor };
    },

    purgeProposals: (limit) =>
      repo.purgeExpiredProposals(new Date(Date.now() - 30 * 86_400_000), limit),
  };
}
