import { BOOKING_STATUSES, labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Badge, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate, formatMoney } from '../../../lib/format.js';
import { STATUS_TONE } from '../../bookings/status.js';
import { useAdminBookingsQuery } from '../api.js';
import Pager from '../components/Pager.jsx';
import StatusTabs from '../components/StatusTabs.jsx';
import { usePager } from '../components/usePager.js';

/** Booking oversight (`bookings.read`): minimal fields only, no addresses or phone numbers. */
export default function AdminBookingsPage() {
  const [status, setStatus] = useState('');
  const pager = usePager();
  const { data, isFetching, error } = useAdminBookingsQuery({ status, cursor: pager.cursor });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Bookings</h1>
      <StatusTabs
        values={BOOKING_STATUSES}
        value={status}
        onChange={(value) => {
          setStatus(value);
          pager.reset();
        }}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="No bookings">Nothing matches this filter.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Booking</th>
                  <th>Dates</th>
                  <th>Family</th>
                  <th>Carer</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((booking) => (
                  <tr key={booking.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{booking.bookingNumber}</td>
                    <td>
                      {formatDate(booking.startDate)} – {formatDate(booking.endDate)}
                    </td>
                    <td>User #{booking.seekerId}</td>
                    <td>User #{booking.providerId}</td>
                    <td className="tabular-nums">{formatMoney(booking.totalAmount)}</td>
                    <td>{labelFor(booking.paymentStatus)}</td>
                    <td>
                      <Badge tone={STATUS_TONE[booking.status]}>{labelFor(booking.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pager={pager} nextCursor={data?.nextCursor} />
      </Card>
    </div>
  );
}
