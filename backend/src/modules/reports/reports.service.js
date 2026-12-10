import { BadRequestError, ConflictError, NotFoundError } from '../../core/errors/index.js';
import { withTransaction } from '../../db/withTransaction.js';
import { createReportsRepository } from './reports.repository.js';

const FINAL = ['resolved', 'dismissed'];
const ALLOWED = {
  open: ['reviewing', 'resolved', 'dismissed'],
  reviewing: ['resolved', 'dismissed'],
};

/** Report row → DTO. Admins also see who is involved (names only, plan §8.3). */
export function toReportDto(row, people) {
  const person = (id) => {
    const user = people?.get(id);
    return user ? { id, name: user.name, role: user.role, status: user.status } : { id };
  };
  return {
    id: row.id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    bookingId: row.booking_id,
    reporter: person(row.reporter_id),
    target: person(row.target_user_id),
    handledBy: row.handled_by,
    resolutionNote: row.resolution_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Reports (plan §6.12, T5.2). Members report another member or a booking they share; admins with
 * `reports.manage` triage them. Every admin change is audited.
 */
export function createReportsService({ db, users, bookings, audit }) {
  const repo = createReportsRepository(db);

  async function resolveTarget(reporter, { targetUserId, bookingId }) {
    if (bookingId) {
      const booking = await bookings.getRow(bookingId);
      if (!booking || (booking.seeker_id !== reporter.id && booking.provider_id !== reporter.id)) {
        throw new NotFoundError('Booking not found');
      }
      const other = booking.seeker_id === reporter.id ? booking.provider_id : booking.seeker_id;
      if (targetUserId && targetUserId !== other) {
        throw new BadRequestError('That person is not part of this booking', {
          code: 'TARGET_NOT_IN_BOOKING',
        });
      }
      return other;
    }
    if (targetUserId === reporter.id) {
      throw new BadRequestError('You cannot report yourself', { code: 'SELF_REPORT' });
    }
    const target = await users.findById(targetUserId);
    if (!target || target.role === 'admin' || target.status === 'deleted') {
      throw new NotFoundError('User not found');
    }
    return target.id;
  }

  return {
    repo,

    async create(reporter, input) {
      const targetUserId = await resolveTarget(reporter, input);
      const bookingId = input.bookingId ?? null;
      if (await repo.findOpenDuplicate({ reporterId: reporter.id, targetUserId, bookingId })) {
        throw new ConflictError('You already reported this and it is being looked at', {
          code: 'REPORT_ALREADY_OPEN',
        });
      }
      const id = await repo.insert({
        reporter_id: reporter.id,
        target_user_id: targetUserId,
        booking_id: bookingId,
        reason: input.reason,
        details: input.details,
      });
      const row = await repo.findById(id);
      return { id: row.id, status: row.status, reason: row.reason, createdAt: row.created_at };
    },

    async adminList(query) {
      const page = await repo.list(query);
      const people = await users.findManyByIds(
        page.items.flatMap((row) => [row.reporter_id, row.target_user_id]),
      );
      return {
        items: page.items.map((row) => toReportDto(row, people)),
        nextCursor: page.nextCursor,
      };
    },

    async handle(actor, reportId, { status, note }, request) {
      const row = await withTransaction(db, async (trx) => {
        const report = await repo.findByIdForUpdate(reportId, trx);
        if (!report) throw new NotFoundError('Report not found');
        if (!ALLOWED[report.status]?.includes(status)) {
          throw new ConflictError(`A ${report.status} report cannot become ${status}`, {
            code: 'REPORT_STATE',
          });
        }
        await repo.update(
          reportId,
          {
            status,
            handled_by: actor.id,
            ...(FINAL.includes(status) && { resolution_note: note ?? null }),
          },
          trx,
        );
        await audit.record(
          {
            actor,
            action: `report.${status}`,
            targetType: 'report',
            targetId: reportId,
            request,
            meta: { from: report.status },
          },
          trx,
        );
        return repo.findById(reportId, trx);
      });
      const people = await users.findManyByIds([row.reporter_id, row.target_user_id]);
      return toReportDto(row, people);
    },
  };
}
