import { labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Badge, Button, Input } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate, formatMoney } from '../../../lib/format.js';
import { useCountdown } from '../../../lib/useCountdown.js';
import { useRespondToRequestMutation } from '../api.js';

const TONE = {
  pending: 'info',
  accepted: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
  expired: 'warning',
};

function Countdown({ expiresAt }) {
  const seconds = useCountdown(new Date(expiresAt).getTime());
  if (!seconds) return <span className="text-xs text-amber-700">Expired</span>;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return (
    <span className="text-xs text-slate-500">
      Expires in {hours}h {String(minutes).padStart(2, '0')}m
    </span>
  );
}

/** One care request with the actions its viewer may take. */
export default function RequestCard({ request, role }) {
  const [respond, { isLoading, error }] = useRespondToRequestMutation();
  const [note, setNote] = useState('');
  const pending = request.status === 'pending';
  const act = (action) =>
    respond({ id: request.id, action, note })
      .unwrap()
      .catch(() => {});

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-blue-950">
          {role === 'seeker' ? (
            <Link
              to={`/seeker/providers/${request.provider.profileId}`}
              className="hover:underline"
            >
              {request.provider.name}
            </Link>
          ) : (
            `${request.seeker.firstName} · ${request.seeker.city ?? ''}`
          )}
        </h3>
        <div className="flex items-center gap-2">
          {pending && <Countdown expiresAt={request.expiresAt} />}
          <Badge tone={TONE[request.status]}>{labelFor(request.status)}</Badge>
        </div>
      </div>
      <p className="text-sm text-slate-700">
        From {formatDate(request.startDate)} · {request.durationDays} day(s) × {request.hoursPerDay}{' '}
        h · {formatMoney(request.agreedHourlyRate)}/h · about {formatMoney(request.estimatedTotal)}
      </p>
      <p className="text-sm text-slate-600">{request.description}</p>
      <div className="flex flex-wrap gap-1">
        {request.careTypes.map((code) => (
          <Badge key={code}>{labelFor(code)}</Badge>
        ))}
      </div>
      {request.responseNote && (
        <p className="text-sm italic text-slate-500">“{request.responseNote}”</p>
      )}
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {request.bookingId && (
        <Link
          to={`/${role}/bookings/${request.bookingId}`}
          className="text-sm font-semibold text-blue-900 underline"
        >
          Open the booking
        </Link>
      )}
      {pending && role === 'provider' && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Input
              label="Note (optional)"
              value={note}
              maxLength={500}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <Button variant="danger" size="sm" loading={isLoading} onClick={() => act('reject')}>
            Decline
          </Button>
          <Button variant="success" size="sm" loading={isLoading} onClick={() => act('accept')}>
            Accept
          </Button>
        </div>
      )}
      {pending && role === 'seeker' && (
        <div>
          <Button variant="secondary" size="sm" loading={isLoading} onClick={() => act('cancel')}>
            Withdraw request
          </Button>
        </div>
      )}
    </article>
  );
}
