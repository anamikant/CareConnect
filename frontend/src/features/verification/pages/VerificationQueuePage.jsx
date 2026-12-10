import { labelFor, VERIFICATION_STATUSES } from '@careconnect/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Badge, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { cn } from '../../../lib/cn.js';
import { formatDateTime } from '../../../lib/format.js';
import { useVerificationQueueQuery } from '../api.js';

const STATUS_TONE = { pending: 'info', approved: 'success', rejected: 'danger' };

/** Admin queue of verification submissions, by status (pending: oldest first). */
export default function VerificationQueuePage() {
  const [status, setStatus] = useState('pending');
  const [cursors, setCursors] = useState([undefined]);
  const cursor = cursors.at(-1);
  const { data, isFetching, error } = useVerificationQueueQuery({ status, cursor });

  const choose = (next) => {
    setStatus(next);
    setCursors([undefined]);
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Verifications</h1>
      <div role="tablist" className="flex gap-2">
        {VERIFICATION_STATUSES.map((value) => (
          <button
            key={value}
            role="tab"
            type="button"
            aria-selected={status === value}
            onClick={() => choose(value)}
            className={cn(
              'rounded-full px-4 py-1.5 text-sm font-medium',
              status === value
                ? 'bg-blue-900 text-white'
                : 'bg-white text-blue-900 ring-1 ring-blue-200',
            )}
          >
            {labelFor(value)}
          </button>
        ))}
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="Nothing here">No {status} verifications.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Name</th>
                  <th>Role</th>
                  <th>Document</th>
                  <th>Face match</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{item.name ?? `User #${item.userId}`}</td>
                    <td>{labelFor(item.role)}</td>
                    <td>{labelFor(item.documentType)}</td>
                    <td>
                      {item.faceMatchSimilarity === null ? '—' : `${item.faceMatchSimilarity}%`}
                    </td>
                    <td>{formatDateTime(item.submittedAt)}</td>
                    <td>
                      <Badge tone={STATUS_TONE[item.status]}>{labelFor(item.status)}</Badge>
                    </td>
                    <td className="text-right">
                      <Link
                        to={`/admin/verifications/${item.id}`}
                        className="font-semibold text-blue-900 underline"
                      >
                        {item.status === 'pending' ? 'Review' : 'View'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex justify-between">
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
            disabled={!data?.nextCursor}
            onClick={() => setCursors((c) => [...c, data.nextCursor])}
          >
            Next
          </Button>
        </div>
      </Card>
    </div>
  );
}
