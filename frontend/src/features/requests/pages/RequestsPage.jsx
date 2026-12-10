import { CARE_REQUEST_STATUSES, labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Alert, Button, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { cn } from '../../../lib/cn.js';
import { selectUser } from '../../auth/authSlice.js';
import { useCareRequestsQuery } from '../api.js';
import RequestCard from '../components/RequestCard.jsx';

/** Seeker "Sent" and provider "Received" care requests (plan T4.4). */
export default function RequestsPage() {
  const user = useSelector(selectUser);
  const box = user.role === 'provider' ? 'received' : 'sent';
  const [status, setStatus] = useState('pending');
  const [cursors, setCursors] = useState([undefined]);
  const { data, isLoading, error } = useCareRequestsQuery({
    box,
    status: status || undefined,
    cursor: cursors.at(-1),
  });
  const choose = (value) => {
    setStatus(value);
    setCursors([undefined]);
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">
        {box === 'received' ? 'Received requests' : 'Sent requests'}
      </h1>
      <div role="tablist" className="flex flex-wrap gap-2">
        {[...CARE_REQUEST_STATUSES, ''].map((value) => (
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
        <EmptyState title="No requests here">
          {box === 'sent'
            ? 'Find a carer and send a request from their profile.'
            : 'New requests from families appear here.'}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {data.items.map((request) => (
            <RequestCard key={request.id} request={request} role={user.role} />
          ))}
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
        </div>
      )}
    </div>
  );
}
