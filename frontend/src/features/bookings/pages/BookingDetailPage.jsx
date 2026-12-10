import { labelFor } from '@careconnect/shared';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router';
import { Alert, Badge, Card, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate, formatDateTime, formatMoney } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import BookingReview from '../../reviews/components/BookingReview.jsx';
import { useBookingQuery } from '../api.js';
import BookingActions from '../components/BookingActions.jsx';
import { PaymentEditor, RequirementsEditor } from '../components/BookingEditors.jsx';
import BookingTimeline from '../components/BookingTimeline.jsx';
import ChangeProposal from '../components/ChangeProposal.jsx';
import { STATUS_TONE } from '../status.js';

function Term({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{children}</dd>
    </div>
  );
}

/** One booking: terms, contact block (after confirmation), actions, changes and history. */
export default function BookingDetailPage() {
  const id = Number(useParams().id);
  const user = useSelector(selectUser);
  const { data: booking, isLoading, error } = useBookingQuery(id);

  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;

  const other = booking.viewerRole === 'seeker' ? booking.provider : booking.seeker;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link to={`/${user.role}/bookings`} className="text-sm font-semibold text-blue-900 underline">
        ← All bookings
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-blue-950">Booking {booking.bookingNumber}</h1>
          <p className="text-slate-600">
            With {other.name} · {booking.serviceCity}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone={STATUS_TONE[booking.status]}>{labelFor(booking.status)}</Badge>
          <Badge>{labelFor(booking.paymentStatus)}</Badge>
        </div>
      </header>

      {booking.status === 'pending_confirmation' && booking.viewerRole === 'seeker' && (
        <Alert tone="warning" title="Please confirm">
          The carer accepted your request. Confirm the booking to share contact details and go
          ahead.
        </Alert>
      )}
      {booking.status === 'cancelled' && (
        <Alert tone="info">
          Cancelled {formatDateTime(booking.cancelledAt)}. Reason: {booking.cancelReason}
        </Alert>
      )}

      <Card title="Terms" actions={<BookingActions booking={booking} />}>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <Term label="Dates">
            {formatDate(booking.startDate)} – {formatDate(booking.endDate)}
          </Term>
          <Term label="Schedule">
            {booking.durationDays} day(s) × {booking.hoursPerDay} h
          </Term>
          <Term label="Rate">{formatMoney(booking.hourlyRate)}/h</Term>
          <Term label="Total">{formatMoney(booking.totalAmount)}</Term>
          <Term label="Care">{booking.serviceRequirements.map(labelFor).join(', ') || '—'}</Term>
        </dl>
        {booking.description && (
          <p className="mt-4 text-sm text-slate-600">{booking.description}</p>
        )}
      </Card>

      <Card title="Contact">
        {booking.contactRevealed ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Term label={booking.viewerRole === 'seeker' ? 'Carer' : 'Family'}>{other.name}</Term>
            <Term label="Phone">
              <a href={`tel:${other.phone}`} className="text-blue-900 underline">
                {other.phone}
              </a>
            </Term>
            <Term label="Service address">
              {[
                booking.serviceAddress.line1,
                booking.serviceAddress.line2,
                booking.serviceAddress.city,
                booking.serviceAddress.postalCode,
              ]
                .filter(Boolean)
                .join(', ')}
            </Term>
            {booking.emergencyInstructions && (
              <Term label="Emergency instructions">{booking.emergencyInstructions}</Term>
            )}
          </dl>
        ) : (
          <p className="text-sm text-slate-600">
            Phone numbers and the exact address are shown once the booking is confirmed.
          </p>
        )}
      </Card>

      <Card title="Change the terms">
        <ChangeProposal booking={booking} userId={user.id} />
        {!booking.openProposal &&
          !['pending_confirmation', 'confirmed'].includes(booking.status) && (
            <p className="text-sm text-slate-500">Terms can no longer change.</p>
          )}
      </Card>

      {(booking.viewerRole === 'seeker' || booking.viewerRole === 'provider') && (
        <Card title={booking.viewerRole === 'seeker' ? 'Requirements' : 'Payment'}>
          <RequirementsEditor key={booking.version} booking={booking} />
          <PaymentEditor booking={booking} />
        </Card>
      )}

      {booking.status === 'completed' && (
        <Card title="Review">
          <BookingReview booking={booking} />
        </Card>
      )}

      <Card title="History">
        <BookingTimeline bookingId={booking.id} />
      </Card>
    </div>
  );
}
