import { BOOKING_STATUSES, labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Alert, Badge, Button, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { cn } from '../../../lib/cn.js';
import { formatDate, formatMoney } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import { useBookingsQuery } from '../api.js';
import { STATUS_TONE } from '../status.js';

/** Bookings by status for the signed-in seeker or provider (plan T4.4). */
export default function BookingsPage() {
  const user = useSelector(selectUser);
  const [status, setStatus] = useState('');
  const [cursors, setCursors] = useState([undefined]);
  const { data, isLoading, error } = useBookingsQuery({
    status: status || undefined,
    cursor: cursors.at(-1),
  });
  const choose = (value) => {
    setStatus(value);
    setCursors([undefined]);
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Bookings</h1>
      <div role="tablist" className="flex flex-wrap gap-2">
        {['', ...BOOKING_STATUSES].map((value) => (
          <button
            key={value || 'all'}
            type="button"
            role="tab"
            aria-selected={status === value}
            onClick={() => choose(value)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium',
              status === value
                ? 'bg-blue-900 text-white'
                : 'bg-white text-blue-900 ring-1 ring-blue-200',
            )}
          >
            {value ? labelFor(value) : 'All'}
          </button>
        ))}
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {isLoading ? (
        <Spinner className="m-auto text-blue-900" />
      ) : !data?.items.length ? (
        <EmptyState title="No bookings yet">
          Bookings appear here once a care request is accepted.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((booking) => {
            const other = user.role === 'seeker' ? booking.provider : booking.seeker;
            return (
              <li key={booking.id}>
                <Link
                  to={`/${user.role}/bookings/${booking.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300"
                >
                  <div>
                    <p className="font-semibold text-blue-950">
                      {booking.bookingNumber} · {other.name}
                    </p>
                    <p className="text-sm text-slate-600">
                      {formatDate(booking.startDate)} – {formatDate(booking.endDate)} ·{' '}
                      {formatMoney(booking.totalAmount)}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[booking.status]}>{labelFor(booking.status)}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data?.items.length > 0 && (
        <div className="flex justify-between">
          <Button
            variant="ghost"
            size="sm"
            disabled={cursors.length === 1}
            onClick={() => setCursors((c) => c.slice(0, -1))}
          >
            Previous
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!data.nextCursor}
            onClick={() => setCursors((c) => [...c, data.nextCursor])}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
