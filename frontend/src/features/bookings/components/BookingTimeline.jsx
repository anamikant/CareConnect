import { labelFor } from '@careconnect/shared';
import { formatDateTime } from '../../../lib/format.js';
import { useBookingEventsQuery } from '../api.js';

const TEXT = {
  created: 'Booking created',
  confirmed: 'Confirmed by the family',
  started: 'Care started',
  completed: 'Care completed',
  cancelled: 'Cancelled',
  change_proposed: 'Change proposed',
  change_accepted: 'Change accepted',
  change_rejected: 'Change declined',
  requirements_updated: 'Requirements updated',
  payment_updated: 'Payment status updated',
};

/** History from `booking_events`, oldest first. */
export default function BookingTimeline({ bookingId }) {
  const { data: events = [] } = useBookingEventsQuery(bookingId);
  return (
    <ol className="relative flex flex-col gap-3 border-l border-slate-200 pl-4">
      {events.map((event) => (
        <li key={event.id} className="text-sm">
          <span
            className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-blue-900"
            aria-hidden="true"
          />
          <p className="font-medium text-slate-800">
            {TEXT[event.type] ?? event.type}
            {event.actorRole && event.actorRole !== 'system' && (
              <span className="font-normal text-slate-500"> · {labelFor(event.actorRole)}</span>
            )}
          </p>
          {event.type === 'cancelled' && event.diff?.reason && (
            <p className="text-slate-600">Reason: {event.diff.reason}</p>
          )}
          {event.type === 'payment_updated' && event.diff && (
            <p className="text-slate-600">
              {labelFor(event.diff.from)} → {labelFor(event.diff.to)}
            </p>
          )}
          <p className="text-xs text-slate-400">{formatDateTime(event.createdAt)}</p>
        </li>
      ))}
    </ol>
  );
}
